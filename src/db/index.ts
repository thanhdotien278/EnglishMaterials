import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema';

const globalForDb = globalThis as unknown as {
  __pgPool?: Pool;
  __pgPoolUrl?: string;
};

function getConnectionString(): string | undefined {
  const url = process.env.DATABASE_URL?.trim();
  return url ? url : undefined;
}

function isPooledConnectionUrl(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    return (
      host.includes('-pooler.') ||
      host.includes('pooler.supabase.com') ||
      parsed.port === '6543'
    );
  } catch {
    return false;
  }
}

/**
 * Returns a singleton pg.Pool configured from DATABASE_URL, or null when unset.
 */
export function getPool(): Pool | null {
  const connectionString = getConnectionString();
  if (!connectionString) {
    return null;
  }

  if (globalForDb.__pgPool && globalForDb.__pgPoolUrl === connectionString) {
    return globalForDb.__pgPool;
  }

  if (globalForDb.__pgPool) {
    void globalForDb.__pgPool.end().catch(() => {});
  }

  const isVercel = process.env.VERCEL === '1';
  const isPooled = isPooledConnectionUrl(connectionString);

  const poolConfig: PoolConfig = {
    connectionString,
    connectionTimeoutMillis: isPooled || isVercel ? 10000 : 3000,
    idleTimeoutMillis: 10000,
    max: isVercel ? 5 : 10,
  };

  if (!isPooled) {
    poolConfig.statement_timeout = isVercel ? 15000 : 3000;
  }

  const pool = new Pool(poolConfig);

  if (typeof pool.on === 'function') {
    pool.on('error', () => {});
  }

  globalForDb.__pgPool = pool;
  globalForDb.__pgPoolUrl = connectionString;

  return pool;
}

/**
 * Returns a Drizzle ORM instance backed by standard node-postgres, or null when DATABASE_URL is unset.
 */
export function getDb(): NodePgDatabase<typeof schema> | null {
  const pool = getPool();
  if (!pool) {
    return null;
  }
  return drizzle(pool, { schema });
}

/**
 * Executes a lightweight SELECT 1 against PostgreSQL without exposing secrets or stack traces.
 */
export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    const pool = getPool();
    if (!pool) {
      return false;
    }

    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
