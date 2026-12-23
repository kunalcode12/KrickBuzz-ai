import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import type { Config } from '../config';
import type { Logger } from '../lib/logger';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface DatabaseHandle {
  db: Database;
  close(): Promise<void>;
}

const MIGRATION_LOCK = 7_265_001;

/** The folder sits next to this file in development and next to the bundle in production. */
function migrationsFolder(): string {
  return fileURLToPath(new URL('./migrations', import.meta.url));
}

function poolConfig(url: string, poolSize: number): pg.PoolConfig {
  const parsed = new URL(url);
  const local = ['localhost', '127.0.0.1'].includes(parsed.hostname);
  // `sslmode` in the URL would override the `ssl` option below.
  parsed.searchParams.delete('sslmode');
  return {
    connectionString: parsed.toString(),
    max: poolSize,
    keepAlive: true,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
    query_timeout: 10_000,
    // Supabase signs its certificate with its own CA. Traffic is encrypted either way.
    ssl: local ? undefined : { rejectUnauthorized: false },
  };
}

async function openPostgres(url: string, poolSize: number, log: Logger): Promise<DatabaseHandle> {
  const pool = new pg.Pool(poolConfig(url, poolSize));
  // An error event without a listener ends the process, and the pool does not listen to a connection
  // while a transaction is using it. So every connection gets a listener of its own.
  pool.on('connect', (connection) => {
    connection.on('error', (error) => log.warn({ err: error }, 'Database connection dropped'));
  });
  pool.on('error', () => undefined);

  // Two servers may start together, so only one of them runs migrations at a time.
  const client = await pool.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK]);
    await migrate(drizzle(client), { migrationsFolder: migrationsFolder() });
  } finally {
    await client.query('select pg_advisory_unlock($1)', [MIGRATION_LOCK]).catch(() => undefined);
    client.release();
  }
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

/**
 * Postgres compiled to WebAssembly. It lets the project run and be tested with nothing installed,
 * and is never used in production.
 */
async function openEmbedded(dataDir: string | undefined): Promise<DatabaseHandle> {
  const [{ PGlite }, pgliteDriver, { migrate: migrateLite }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
  ]);
  if (dataDir && !existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = pgliteDriver.drizzle(client, { schema });
  await migrateLite(db, { migrationsFolder: migrationsFolder() });
  return { db: db as unknown as Database, close: () => client.close() };
}

export function openDatabase(config: Config, log: Logger): Promise<DatabaseHandle> {
  const { url, poolSize } = config.database;
  if (url) return openPostgres(url, poolSize, log);
  log.warn('DATABASE_URL is empty, so a local embedded database is used');
  return openEmbedded(config.env === 'test' ? undefined : '.data/postgres');
}
