import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseTemplate: string;
  }
}

/** Creates one migrated database up front. Every test starts from a copy, which is much faster. */
export default async function setup(project: TestProject) {
  const folder = await mkdtemp(join(tmpdir(), 'krikbuzz-test-'));
  const template = join(folder, 'database.tar');

  const client = new PGlite();
  await migrate(drizzle(client), { migrationsFolder: 'src/db/migrations' });
  const dump = await client.dumpDataDir('none');
  await writeFile(template, Buffer.from(await dump.arrayBuffer()));
  await client.close();

  project.provide('databaseTemplate', template);
  return () => rm(folder, { recursive: true, force: true });
}
