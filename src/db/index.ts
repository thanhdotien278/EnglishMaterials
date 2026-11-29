import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const globalForDb = globalThis as unknown as {
  __pgPool?: Pool;
  __pgPoolUrl?: string;
};

function getConnectionString(): string | undefined {
  const url = process.env.DATABASE_URL?.trim();
  return url ? url : undefined;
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

  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 10000,
    statement_timeout: 3000,
    max: 10,
  });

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
