import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.fn();
const endMock = vi.fn().mockResolvedValue(undefined);
const onMock = vi.fn();
const poolConstructorMock = vi.fn();

vi.mock('pg', () => {
  class MockPool {
    query = queryMock;
    end = endMock;
    on = onMock;

    constructor(options: unknown) {
      poolConstructorMock(options);
    }
  }
  return { Pool: MockPool };
});

describe('database health check and /api/health', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalVercel = process.env.VERCEL;

  beforeEach(() => {
    vi.resetModules();
    queryMock.mockReset();
    endMock.mockReset().mockResolvedValue(undefined);
    onMock.mockReset();
    poolConstructorMock.mockReset();
    delete process.env.VERCEL;
    delete (globalThis as { __pgPool?: unknown }).__pgPool;
    delete (globalThis as { __pgPoolUrl?: unknown }).__pgPoolUrl;
  });

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
    if (originalVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = originalVercel;
    }
    vi.stubEnv('NODE_ENV', originalNodeEnv ?? 'test');
  });

  it('constructs Pool with trimmed DATABASE_URL, timeouts, error listener, and returns 200 with Cache-Control: no-store', async () => {
    process.env.DATABASE_URL =
      '  postgresql://postgres:secret@127.0.0.1:5433/db  ';
    queryMock.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });

    const { checkDatabaseConnection, getDb } = await import('@/db');
    const { GET } = await import('@/app/api/health/route');

    expect(getDb()).not.toBeNull();
    expect(poolConstructorMock).toHaveBeenCalledWith({
      connectionString: 'postgresql://postgres:secret@127.0.0.1:5433/db',
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 10000,
      statement_timeout: 3000,
      max: 10,
    });
    expect(onMock).toHaveBeenCalledWith('error', expect.any(Function));

    await expect(checkDatabaseConnection()).resolves.toBe(true);
    expect(queryMock).toHaveBeenCalledWith('SELECT 1');

    queryMock.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      database: 'connected',
    });
  });

  it('caches singleton pool in production and ends previous pool when DATABASE_URL changes', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.DATABASE_URL =
      'postgresql://postgres:secret@127.0.0.1:5433/db1';

    const { getPool } = await import('@/db');
    const first = getPool();
    const second = getPool();
    expect(first).toBe(second);
    expect(poolConstructorMock).toHaveBeenCalledTimes(1);

    process.env.DATABASE_URL =
      'postgresql://postgres:secret@127.0.0.1:5433/db2';
    const third = getPool();
    expect(third).not.toBe(first);
    expect(endMock).toHaveBeenCalledTimes(1);
    expect(poolConstructorMock).toHaveBeenCalledTimes(2);
  });

  it('returns null from getDb() and 503 with Cache-Control: no-store when DATABASE_URL is missing or whitespace', async () => {
    delete process.env.DATABASE_URL;

    const { checkDatabaseConnection, getDb } = await import('@/db');
    const { GET } = await import('@/app/api/health/route');

    expect(getDb()).toBeNull();
    await expect(checkDatabaseConnection()).resolves.toBe(false);

    process.env.DATABASE_URL = '   \t\n  ';
    expect(getDb()).toBeNull();
    await expect(checkDatabaseConnection()).resolves.toBe(false);
    expect(queryMock).not.toHaveBeenCalled();

    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      status: 'error',
      database: 'disconnected',
    });
  });

  it('returns 503 with Cache-Control: no-store without leaking connection string or stack trace on DB failure', async () => {
    const secretUrl =
      'postgresql://postgres:super-secret-pass@127.0.0.1:5433/db';
    process.env.DATABASE_URL = secretUrl;
    queryMock.mockRejectedValueOnce(
      new Error(
        `ECONNREFUSED for ${secretUrl}\n    at Pool.query (pg/lib/pool.js:123)`,
      ),
    );

    const { GET } = await import('@/app/api/health/route');
    const response = await GET();
    const rawBody = await response.text();

    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(JSON.parse(rawBody)).toEqual({
      status: 'error',
      database: 'disconnected',
    });
    expect(rawBody).not.toContain('super-secret-pass');
    expect(rawBody).not.toContain('ECONNREFUSED');
    expect(rawBody).not.toContain('Pool.query');
  });

  it('omits statement_timeout on pooled URLs and tunes pool size/timeouts for Vercel', async () => {
    process.env.VERCEL = '1';
    process.env.DATABASE_URL =
      'postgresql://user:pass@ep-demo-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';

    const { getPool } = await import('@/db');
    getPool();
    expect(poolConstructorMock).toHaveBeenLastCalledWith({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 10000,
      max: 5,
    });

    process.env.DATABASE_URL =
      'postgresql://user:pass@ep-demo.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
    getPool();
    expect(poolConstructorMock).toHaveBeenLastCalledWith({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 10000,
      statement_timeout: 15000,
      max: 5,
    });
  });
});
