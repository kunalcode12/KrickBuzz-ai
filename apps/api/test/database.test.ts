import type { MatchSummary } from '@krikbuzz/shared';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { describeError } from '../src/lib/logger';
import { MatchStore } from '../src/matches/match.store';
import { openTestDatabase, realPostgres } from './support/database';
import { startServer, waitFor, watch } from './support/server';

it('a failed query is logged without its values', async () => {
  const { db, close } = await openTestDatabase();
  const failed = db.execute(sql`select * from nowhere where email = ${'ravi@example.com'}`);
  const error = await failed.then(
    () => new Error('That should have failed'),
    (reason: Error) => reason,
  );
  expect(error.message).toContain('ravi@example.com');
  const logged = JSON.stringify(describeError(error));
  expect(logged).not.toContain('ravi@example.com');
  expect(logged).toContain('select * from nowhere where email = $1');
  expect(logged).toContain('relation \\"nowhere\\" does not exist');
  expect(logged).toContain('database.test.ts');
  await close();
});

it('only throws away the balls of old games', async () => {
  const database = await openTestDatabase();
  const server = await startServer({ database });
  const { match } = server.container;
  await server.bowlUntil(() => match.state.fixture.number === 4, 'wicket');

  const store = new MatchStore(database.db);
  const third = await store.fixture('demo', 3);
  await store.forgetOldBalls('demo', 4, 2);
  const kept = await store.ballsAfter('demo', 0, 1000);
  expect(kept.map((ball) => ball.seq)).toEqual(
    Array.from({ length: match.lastSeq - third!.firstSeq + 1 }, (_, i) => third!.firstSeq + i),
  );

  const { body } = await server.get('/api/matches');
  expect(body.matches.filter((m: MatchSummary) => m.status === 'finished')).toHaveLength(3);
  expect((await server.get('/api/matches/demo-3')).status).toBe(200);
  expect((await server.get('/api/matches/demo-2')).status).toBe(404);
  await server.close();
  await database.close();
});

/* The embedded database has no connections to lose, so these need a real Postgres. */
describe.skipIf(!realPostgres)('when Postgres drops connections', () => {
  it('only the transaction using one fails', async () => {
    const { db, close } = await openTestDatabase();
    const cutOff = db.transaction((tx) =>
      tx.execute(sql`select pg_terminate_backend(pg_backend_pid())`),
    );
    await expect(cutOff).rejects.toThrow();
    const { rows } = await db.execute(sql`select 1 as works`);
    expect(rows).toEqual([{ works: 1 }]);
    await close();
  });

  it('the match goes on, with every ball exactly once', async () => {
    const database = await openTestDatabase();
    const server = await startServer({ database, bowling: true, env: { BALL_INTERVAL_MS: '50' } });
    const fan = await watch(server.address, 0);
    for (let cut = 1; cut <= 3; cut++) {
      await waitFor(() => fan.seqs.length >= cut * 10, 10_000);
      await database.db.execute(sql`
        select pg_terminate_backend(pid) from pg_stat_activity
        where datname = current_database() and pid <> pg_backend_pid()`);
    }
    await waitFor(() => fan.seqs.length >= 40, 10_000);
    expect(fan.seqs).toEqual(fan.seqs.map((_, i) => i + 1));
    fan.close();
    await server.close();
    await database.close();
  });
});
