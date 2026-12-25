import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import pg from 'pg';
import { inject } from 'vitest';
import { loadConfig } from '../../src/config';
import { openDatabase, type Database, type DatabaseHandle } from '../../src/db/client';
import * as schema from '../../src/db/schema';
import { createLogger } from '../../src/lib/logger';

/** Set TEST_DATABASE_URL to run the tests against a real Postgres server, as CI does. */
export const realPostgres = process.env.TEST_DATABASE_URL;

/** A fresh, migrated database that nobody else is using. */
export const openTestDatabase = (): Promise<DatabaseHandle> =>
  realPostgres ? createOnServer(realPostgres) : openInMemory();

async function openInMemory(): Promise<DatabaseHandle> {
  const template = await readFile(inject('databaseTemplate'));
  const client = new PGlite({ loadDataDir: new Blob([new Uint8Array(template)]) });
  await client.waitReady;
  return {
    db: drizzle(client, { schema }) as unknown as Database,
    close: () => client.close(),
  };
}

async function createOnServer(serverUrl: string): Promise<DatabaseHandle> {
  const name = `krikbuzz_test_${randomUUID().slice(0, 8)}`;
  const run = async (sql: string) => {
    const client = new pg.Client(serverUrl);
    await client.connect();
    await client.query(sql).finally(() => client.end());
  };
  await run(`create database ${name}`);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const config = loadConfig({ NODE_ENV: 'test', DATABASE_URL: url.toString() });
  const handle = await openDatabase(config, createLogger(config));
  return {
    db: handle.db,
    async close() {
      await handle.close();
      await run(`drop database ${name} with (force)`);
    },
  };
}
