import {
  bucketFor,
  BUCKETS,
  nextOver,
  pointsFor,
  type Bucket,
  type Prediction,
} from '@krikbuzz/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startServer, waitFor, watch, type TestServer } from './support/server';

let server: TestServer;
beforeEach(async () => {
  server = await startServer();
});
afterEach(() => server.close());

const PATH = '/api/matches/demo/predictions';
const live = () => server.container.match.state;
const upcoming = () => nextOver(live())!;
const finishOver = () =>
  server.bowlUntil(() => server.container.match.state.innings.at(-1)!.overs.at(-1)!.complete);

describe('placing a prediction', () => {
  it('accepts the next over', async () => {
    await server.bowl(1);
    const { token } = await server.signUp();
    const { status, body } = await server.post(
      PATH,
      { innings: 1, over: 1, bucket: '6-10' },
      token,
    );
    expect(status).toBe(201);
    expect(body.prediction).toMatchObject({
      innings: 1,
      over: 1,
      bucket: '6-10',
      status: 'open',
      points: null,
    });
  });

  it('is open for the first over until its first ball', async () => {
    const { token } = await server.signUp();
    const pick = { innings: 1, over: 0, bucket: '0-5' };
    expect((await server.post(PATH, pick, token)).status).toBe(201);

    const late = await server.signUp();
    await server.bowl(1);
    const { status, body } = await server.post(PATH, pick, late.token);
    expect(status).toBe(409);
    expect(body.error.code).toBe('OVER_LOCKED');
  });

  it('refuses a second prediction for the same over, even with another bucket', async () => {
    const { token } = await server.signUp();
    const pick = { innings: 1, over: 3 };
    expect((await server.post(PATH, { ...pick, bucket: '0-5' }, token)).status).toBe(201);
    const again = await server.post(PATH, { ...pick, bucket: '11+' }, token);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_PREDICTED');
  });

  it('keeps exactly one when a fan taps twenty times at once', async () => {
    const { token } = await server.signUp();
    const replies = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        server.post(PATH, { innings: 1, over: 2, bucket: BUCKETS[i % 3] }, token),
      ),
    );
    expect(replies.filter((r) => r.status === 201)).toHaveLength(1);
    expect(replies.filter((r) => r.status === 409)).toHaveLength(19);
    const mine = await server.get(`${PATH}/me`, token);
    expect(mine.body.predictions).toHaveLength(1);
  });

  it('lists the picks of a fan oldest first, with the crowd for the next over', async () => {
    const { token } = await server.signUp();
    for (const over of [4, 0, 11]) {
      await server.post(PATH, { innings: 1, over, bucket: '0-5' }, token);
    }
    const { body } = await server.get(`${PATH}/me`, token);
    expect(body.predictions.map((p: Prediction) => p.over)).toEqual([0, 4, 11]);
    expect(body.next).toEqual({
      innings: 1,
      over: 0,
      counts: { '0-5': 1, '6-10': 0, '11+': 0 },
    });
  });

  it('refuses overs and buckets that do not exist', async () => {
    const { token } = await server.signUp();
    for (const pick of [
      { innings: 1, over: 20, bucket: '0-5' },
      { innings: 3, over: 1, bucket: '0-5' },
      { innings: 1, over: -1, bucket: '0-5' },
      { innings: 1, over: 1.5, bucket: '0-5' },
      { innings: 1, over: 1, bucket: '7' },
      {},
    ]) {
      expect((await server.post(PATH, pick, token)).status).toBe(400);
    }
  });

  it('never accepts a pick once the over is under way, even in a race', async () => {
    const fans = await Promise.all(Array.from({ length: 12 }, () => server.signUp()));
    await finishOver();
    const { innings, over } = upcoming();

    const [replies, bowled] = await Promise.all([
      Promise.all(
        fans.map((fan) => server.post(PATH, { innings, over, bucket: '6-10' }, fan.token)),
      ),
      server.bowl(1),
    ]);
    expect(bowled[0]).toMatchObject({ innings, over });
    for (const { status } of replies) expect([201, 409]).toContain(status);

    const late = await server.post(PATH, { innings, over, bucket: '0-5' }, fans[0]!.token);
    expect(late.status).toBe(409);
  });
});

describe('scoring', () => {
  it('gives 10 for the right bucket, 3 for the one next to it and 0 otherwise', async () => {
    await server.bowl(1);
    const fan = await watch(server.address);
    const fans = await Promise.all(BUCKETS.map((bucket) => server.signUp(`Fan of ${bucket}`)));
    await Promise.all(
      BUCKETS.map((bucket, i) =>
        server.post(PATH, { innings: 1, over: 1, bucket }, fans[i]!.token),
      ),
    );
    await server.bowlUntil(() => live().innings[0]!.overs[1]?.complete ?? false);

    const { runs } = live().innings[0]!.overs[1]!;
    const actual = bucketFor(runs);
    for (const [i, bucket] of BUCKETS.entries()) {
      const { body } = await server.get(`${PATH}/me`, fans[i]!.token);
      expect(body.predictions[0]).toMatchObject({
        status: 'scored',
        points: pointsFor(bucket, actual),
      });
    }

    const board = await waitFor(() => fan.ofType('leaderboard').at(-1));
    expect(board.leaderboard[0]).toMatchObject({ name: `Fan of ${actual}`, points: 10, exact: 1 });
    expect(fan.ofType('over').at(-1)).toMatchObject({ innings: 1, over: 1, runs, bucket: actual });
    fan.close();
  });

  it('shows the leaderboard with the fan who is asking', async () => {
    const fans = await Promise.all(['A', 'B', 'C'].map((name) => server.signUp(name)));
    const place = (fan: number, over: number, bucket: Bucket) =>
      server.post(PATH, { innings: 1, over, bucket }, fans[fan]!.token);
    await Promise.all([place(0, 0, '0-5'), place(0, 1, '6-10'), place(1, 0, '11+')]);
    await server.bowlUntil(() => live().innings[0]!.overs[1]?.complete ?? false);

    const { body } = await server.get('/api/matches/demo/leaderboard', fans[1]!.token);
    expect(body.leaderboard).toHaveLength(2);
    expect(body.leaderboard.map((r: { rank: number }) => r.rank)).toEqual([1, 2]);
    expect(body.leaderboard[0].points).toBeGreaterThanOrEqual(body.leaderboard[1].points);
    expect(body.me).toMatchObject({ userId: fans[1]!.user.id, predictions: 1 });
    expect((await server.get('/api/matches/demo/leaderboard')).body.me).toBeNull();
  });

  it('cancels predictions for overs that are never bowled', async () => {
    const { token } = await server.signUp();
    await server.post(PATH, { innings: 1, over: 19, bucket: '6-10' }, token);
    await server.bowlUntil(() => live().innings.length === 2, 'wicket');
    const { body } = await server.get(`${PATH}/me`, token);
    expect(body.predictions[0]).toMatchObject({ status: 'void', points: null });
    expect((await server.get('/api/matches/demo/leaderboard')).body.leaderboard).toEqual([]);
  });
});

it('tells everyone how the crowd is picking, once per second at most', async () => {
  const fan = await watch(server.address);
  const fans = await Promise.all(Array.from({ length: 6 }, () => server.signUp()));
  await Promise.all(
    fans.map(({ token }) => server.post(PATH, { innings: 1, over: 0, bucket: '6-10' }, token)),
  );
  const picks = await waitFor(() => fan.ofType('picks').at(-1));
  expect(picks.counts).toEqual({ '0-5': 0, '6-10': 6, '11+': 0 });
  expect(fan.ofType('picks')).toHaveLength(1);
  fan.close();
});
