import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  enforceRateLimits,
  extractClientIp,
  type RateLimitDb,
  type RateLimitRule,
} from '@/lib/rate-limit';

const pgDialect = new PgDialect();

function compileSql(expr: unknown): { sql: string; params: unknown[] } {
  return pgDialect.sqlToQuery(expr as SQL);
}

interface FakeRow {
  id: string;
  key: string;
  count: number;
  lastRequest: number;
}

function createFakeRateLimitDb(getNow: () => number, rule: RateLimitRule) {
  const rows = new Map<string, FakeRow>();
  const compiledSets: Array<{
    count: { sql: string; params: unknown[] };
    lastRequest: { sql: string; params: unknown[] };
  }> = [];

  const db = {
    insert: () => ({
      values: (val: FakeRow) => ({
        onConflictDoUpdate: (opts: {
          set: { count: unknown; lastRequest: unknown };
        }) => {
          compiledSets.push({
            count: compileSql(opts.set.count),
            lastRequest: compileSql(opts.set.lastRequest),
          });
          return {
            returning: async () => {
              const nowMs = getNow();
              const cutoffMs = nowMs - rule.windowSec * 1000;
              const existing = rows.get(val.key);
              if (!existing) {
                rows.set(val.key, { ...val });
                return [{ count: val.count, lastRequest: val.lastRequest }];
              }
              if (existing.lastRequest <= cutoffMs) {
                existing.count = 1;
                existing.lastRequest = nowMs;
              } else if (existing.count <= rule.max) {
                existing.count += 1;
              }
              return [
                { count: existing.count, lastRequest: existing.lastRequest },
              ];
            },
          };
        },
      }),
    }),
    delete: () => ({
      where: async () => [],
    }),
  } as unknown as RateLimitDb;

  return { db, rows, compiledSets };
}

describe('@/lib/rate-limit', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('allows requests within threshold, blocks with 429 + retryAfterSec above threshold, and resets after window expires', async () => {
    let nowMs = 1_797_600_000_000;
    const rule: RateLimitRule = { name: 'unit-test', windowSec: 10, max: 2 };
    const { db, compiledSets } = createFakeRateLimitDb(() => nowMs, rule);

    const first = await checkRateLimit(rule, 'user:u1', {
      db,
      now: () => nowMs,
    });
    expect(first).toEqual({
      ok: true,
      count: 1,
      remaining: 1,
      resetAtMs: nowMs + 10_000,
    });

    nowMs += 2_000;
    const second = await checkRateLimit(rule, 'user:u1', {
      db,
      now: () => nowMs,
    });
    expect(second).toEqual({
      ok: true,
      count: 2,
      remaining: 0,
      resetAtMs: 1_797_600_010_000,
    });

    nowMs += 1_000;
    const blocked = await checkRateLimit(rule, 'user:u1', {
      db,
      now: () => nowMs,
    });
    expect(blocked).toEqual({
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 7,
    });

    // Verify atomic CASE SQL casts bigint/integer and uses cutoff boundary
    const latestSet = compiledSets[compiledSets.length - 1]!;
    expect(latestSet.count.sql).toContain('::bigint');
    expect(latestSet.count.sql).toContain('::integer');
    expect(latestSet.count.sql).toContain('CASE WHEN');
    expect(latestSet.lastRequest.sql).toContain('::bigint');

    // Advance to exact window expiration (10s after window start)
    nowMs = 1_797_600_010_000;
    const afterReset = await checkRateLimit(rule, 'user:u1', {
      db,
      now: () => nowMs,
    });
    expect(afterReset).toEqual({
      ok: true,
      count: 1,
      remaining: 1,
      resetAtMs: nowMs + 10_000,
    });
  });

  it('fails closed with 503 when db is null or throws an error', async () => {
    const rule: RateLimitRule = { name: 'fail-closed', windowSec: 60, max: 5 };
    expect(await checkRateLimit(rule, 'user:u1', { db: null })).toEqual({
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const brokenDb = {
      insert: () => ({
        values: () => ({
          onConflictDoUpdate: () => ({
            returning: async () => {
              throw new Error('relation "rate_limit" does not exist');
            },
          }),
        }),
      }),
      delete: () => ({ where: async () => [] }),
    } as unknown as RateLimitDb;

    expect(await checkRateLimit(rule, 'user:u1', { db: brokenDb })).toEqual({
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });
    expect(errSpy).toHaveBeenCalledTimes(1);
  });

  it('enforceRateLimits stops at the first blocked rule without consuming later buckets', async () => {
    const nowMs = 1_797_600_000_000;
    const burstRule: RateLimitRule = { name: 'burst', windowSec: 10, max: 1 };
    const minuteRule: RateLimitRule = { name: 'minute', windowSec: 60, max: 5 };
    const { db, rows } = createFakeRateLimitDb(() => nowMs, burstRule);

    expect(
      await enforceRateLimits(
        [
          { rule: burstRule, identifier: 'user:u1' },
          { rule: minuteRule, identifier: 'user:u1' },
        ],
        { db, now: () => nowMs },
      ),
    ).toMatchObject({ ok: true });

    const blocked = await enforceRateLimits(
      [
        { rule: burstRule, identifier: 'user:u1' },
        { rule: minuteRule, identifier: 'user:u1' },
      ],
      { db, now: () => nowMs },
    );
    expect(blocked).toEqual({
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 10,
    });
    expect(rows.get('rl:minute:user:u1')?.count).toBe(1);
  });

  it('extractClientIp validates single IPs, normalizes mapped IPv6, rejects spoofable chains, and honors VERCEL header', () => {
    vi.stubEnv('VERCEL', '');
    expect(
      extractClientIp(
        new Request('http://localhost/test', {
          headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' },
        }),
      ),
    ).toBeNull();
    expect(
      extractClientIp(
        new Request('http://localhost/test', {
          headers: { 'x-vercel-forwarded-for': '198.51.100.7' },
        }),
      ),
    ).toBeNull();
    expect(
      extractClientIp(
        new Request('http://localhost/test', {
          headers: { 'x-real-ip': '::ffff:192.0.2.10' },
        }),
      ),
    ).toBe('192.0.2.10');

    vi.stubEnv('VERCEL', '1');
    expect(
      extractClientIp(
        new Request('http://localhost/test', {
          headers: {
            'x-vercel-forwarded-for': '203.0.113.5',
            'x-real-ip': '192.0.2.9',
          },
        }),
      ),
    ).toBe('203.0.113.5');
  });

  it('createRateLimitErrorResponse returns 429 with Retry-After and no-store headers or 503', async () => {
    const res429 = createRateLimitErrorResponse(
      {
        ok: false,
        status: 429,
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterSec: 12,
      },
      { message: { vi: 'Chờ', en: 'Wait' } },
    );
    expect(res429.status).toBe(429);
    expect(res429.headers.get('retry-after')).toBe('12');
    expect(res429.headers.get('cache-control')).toBe('no-store');
    expect(await res429.json()).toEqual({
      error: 'RATE_LIMIT_EXCEEDED',
      retryAfterSec: 12,
      message: { vi: 'Chờ', en: 'Wait' },
    });

    const res503 = createRateLimitErrorResponse({
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    });
    expect(res503.status).toBe(503);
    expect(res503.headers.get('cache-control')).toBe('no-store');
    expect(await res503.json()).toEqual({ error: 'DATABASE_UNAVAILABLE' });
  });
});
