import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { and, like, lt, sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { rateLimit } from '@/db/schema';
import { NO_STORE_HEADERS } from '@/lib/rbac-policy';

// Keep custom windows <= 60s so Better Auth's deleteExpiredRows never prunes active buckets.
const SHARED_TABLE_MAX_WINDOW_SEC = 60;
const CUSTOM_KEY_PREFIX = 'rl:';
const PRUNE_PROBABILITY = 0.05;

export interface RateLimitRule {
  name: string;
  windowSec: number;
  max: number;
}

export const RATE_LIMIT_RULES = {
  classesJoinUser: { name: 'classes-join-user', windowSec: 60, max: 10 },
  classesJoinIp: { name: 'classes-join-ip', windowSec: 60, max: 60 },
  passwordChangeUser: { name: 'password-change-user', windowSec: 60, max: 5 },
  aiGradeBurstStudent: {
    name: 'ai-grade-burst-student',
    windowSec: 10,
    max: 2,
  },
  aiGradeMinuteStudent: {
    name: 'ai-grade-minute-student',
    windowSec: 60,
    max: 6,
  },
  aiGradeBurstStaff: { name: 'ai-grade-burst-staff', windowSec: 10, max: 3 },
  aiGradeMinuteStaff: { name: 'ai-grade-minute-staff', windowSec: 60, max: 12 },
  rosterImportUser: { name: 'roster-import-user', windowSec: 60, max: 3 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitDecision =
  | { ok: true; count: number; remaining: number; resetAtMs: number }
  | {
      ok: false;
      status: 429;
      code: 'RATE_LIMIT_EXCEEDED';
      retryAfterSec: number;
    }
  | { ok: false; status: 503; code: 'DATABASE_UNAVAILABLE' };

export type RateLimitDb = Pick<
  NonNullable<ReturnType<typeof getDb>>,
  'insert' | 'delete'
>;

export interface RateLimitDeps {
  db?: RateLimitDb | null;
  now?: () => number;
}

function normalizeClientIp(raw: string): string | null {
  const lower = raw.toLowerCase();
  if (isIP(lower) === 4) {
    return lower;
  }
  if (isIP(lower) === 6) {
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (isIP(mapped) === 4) {
        return mapped;
      }
    }
    return lower;
  }
  return null;
}

/**
 * Extracts a single validated client IP without trusting multi-hop leftmost X-Forwarded-For values.
 */
export function extractClientIp(request: Request): string | null {
  const headers =
    process.env.VERCEL === '1'
      ? ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for']
      : ['x-real-ip', 'x-forwarded-for'];

  for (const name of headers) {
    const value = request.headers.get(name);
    if (!value) {
      continue;
    }
    const parts = value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length !== 1) {
      continue;
    }
    const normalized = normalizeClientIp(parts[0]!);
    if (normalized) {
      return normalized;
    }
  }

  return null;
}

function maybePruneExpiredKeys(
  db: RateLimitDb,
  nowMs: number,
  windowMs: number,
): void {
  if (Math.random() >= PRUNE_PROBABILITY || typeof db.delete !== 'function') {
    return;
  }
  const cutoffMs =
    nowMs - Math.max(windowMs, SHARED_TABLE_MAX_WINDOW_SEC * 1000);
  try {
    Promise.resolve(
      db
        .delete(rateLimit)
        .where(
          and(
            like(rateLimit.key, `${CUSTOM_KEY_PREFIX}%`),
            lt(rateLimit.lastRequest, cutoffMs),
          ),
        ),
    ).catch(() => {});
  } catch {
    // Best-effort cleanup must not break request handling.
  }
}

/**
 * Atomically checks and increments a fixed-window bucket in PostgreSQL `rate_limit`.
 * Fails closed with 503 when the database is unavailable or errors.
 */
export async function checkRateLimit(
  rule: RateLimitRule,
  identifier: string,
  deps: RateLimitDeps = {},
): Promise<RateLimitDecision> {
  const db = deps.db !== undefined ? deps.db : getDb();
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  const nowMs = deps.now ? deps.now() : Date.now();
  const windowMs = rule.windowSec * 1000;
  const cutoffMs = nowMs - windowMs;
  const key = `${CUSTOM_KEY_PREFIX}${rule.name}:${identifier}`;

  try {
    const [row] = await db
      .insert(rateLimit)
      .values({
        id: randomUUID(),
        key,
        count: 1,
        lastRequest: nowMs,
      })
      .onConflictDoUpdate({
        target: rateLimit.key,
        set: {
          // Cap blocked count at max + 1 so allowed (<= max) and blocked (> max) remain distinguishable without overflow.
          count: sql`CASE WHEN ${rateLimit.lastRequest} <= ${cutoffMs}::bigint THEN 1 WHEN ${rateLimit.count} <= ${rule.max}::integer THEN ${rateLimit.count} + 1 ELSE ${rateLimit.count} END`,
          lastRequest: sql`CASE WHEN ${rateLimit.lastRequest} <= ${cutoffMs}::bigint THEN ${nowMs}::bigint ELSE ${rateLimit.lastRequest} END`,
        },
      })
      .returning({
        count: rateLimit.count,
        lastRequest: rateLimit.lastRequest,
      });

    if (!row) {
      return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
    }

    const currentCount = Number(row.count);
    const windowStartMs = Number(row.lastRequest);

    if (currentCount === 1) {
      maybePruneExpiredKeys(db, nowMs, windowMs);
    }

    if (currentCount > rule.max) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((windowStartMs + windowMs - nowMs) / 1000),
      );
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterSec,
      };
    }

    return {
      ok: true,
      count: currentCount,
      remaining: Math.max(0, rule.max - currentCount),
      resetAtMs: windowStartMs + windowMs,
    };
  } catch (error) {
    console.error('[rate-limit] Failed to check rate limit:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}

export async function enforceRateLimits(
  checks: ReadonlyArray<{ rule: RateLimitRule; identifier: string }>,
  deps: RateLimitDeps = {},
): Promise<RateLimitDecision> {
  let lastDecision: RateLimitDecision = {
    ok: true,
    count: 0,
    remaining: 0,
    resetAtMs: 0,
  };

  for (const check of checks) {
    const decision = await checkRateLimit(check.rule, check.identifier, deps);
    if (!decision.ok) {
      return decision;
    }
    lastDecision = decision;
  }

  return lastDecision;
}

export function createRateLimitErrorResponse(
  failure: Extract<RateLimitDecision, { ok: false }>,
  extra: { message?: unknown } = {},
): NextResponse {
  if (failure.status === 429) {
    return NextResponse.json(
      {
        error: failure.code,
        retryAfterSec: failure.retryAfterSec,
        ...(extra.message !== undefined ? { message: extra.message } : {}),
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(failure.retryAfterSec),
        },
      },
    );
  }

  return NextResponse.json(
    {
      error: failure.code,
      ...(extra.message !== undefined ? { message: extra.message } : {}),
    },
    {
      status: 503,
      headers: NO_STORE_HEADERS,
    },
  );
}
