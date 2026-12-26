import { replay, scoreLine, type Ball, type MatchSnapshot } from '@krikbuzz/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveMatch } from '../src/matches/live-match';
import { openTestDatabase } from './support/database';
import { startServer, waitFor, watch, type TestServer } from './support/server';

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

describe('live feed', () => {
  let server: TestServer;
  beforeAll(async () => {
    server = await startServer();
    await server.bowl(30);
  });
  afterAll(() => server.close());

  it('lists the demo match first', async () => {
    const { body } = await server.get('/api/matches');
    expect(body.matches[0]).toMatchObject({ id: 'demo', status: 'live', lastSeq: 30 });
    expect(body.matches.some((m: { status: string }) => m.status === 'upcoming')).toBe(true);
  });

  it('returns every ball after a sequence number, in order', async () => {
    const all = await server.get('/api/matches/demo/balls?since=0');
    expect(all.body.balls.map((b: Ball) => b.seq)).toEqual(range(1, 30));
    const some = await server.get('/api/matches/demo/balls?since=27');
    expect(some.body.balls.map((b: Ball) => b.seq)).toEqual([28, 29, 30]);
    expect((await server.get('/api/matches/demo/balls?since=30')).body.balls).toEqual([]);
    expect((await server.get('/api/matches/demo/balls?since=abc')).status).toBe(400);
  });

  it('keeps a scorecard that matches the stored balls exactly', async () => {
    const { body } = await server.get('/api/matches/demo');
    const { state, balls } = body as MatchSnapshot;
    expect(replay(state.fixture, balls)).toEqual(state);
    const last = balls.at(-1)!;
    expect(last.score).toEqual(scoreLine(state.innings[last.innings - 1]!));
    expect(last.score.legalBalls).toBe(balls.filter((b) => b.legal).length);
  });

  it('answers 304 when nothing has changed', async () => {
    const url = `http://${server.address}/api/matches/demo`;
    const first = await fetch(url);
    // What a browser sends when the page is reloaded.
    const headers = { 'If-None-Match': first.headers.get('etag')!, 'Cache-Control': 'max-age=0' };
    const second = await fetch(url, { headers });
    expect(second.status).toBe(304);
  });
});

describe('WebSocket', () => {
  let server: TestServer;
  beforeAll(async () => {
    server = await startServer();
    await server.bowl(20);
  });
  afterAll(() => server.close());

  it('sends only live balls when no sequence number is given', async () => {
    const fan = await watch(server.address);
    const { lastSeq } = server.container.match;
    await server.bowl(2);
    await waitFor(() => fan.seqs.length === 2);
    expect(fan.seqs).toEqual([lastSeq + 1, lastSeq + 2]);
    fan.close();
  });

  it('replays missed balls in order before the live ones', async () => {
    const first = await watch(server.address);
    await server.bowl(3);
    await waitFor(() => first.seqs.length === 3);
    const lastSeen = first.seqs.at(-1)!;
    first.close();

    await server.bowl(7);
    const again = await watch(server.address, lastSeen);
    await server.bowl(2);
    await waitFor(() => again.seqs.length === 9);
    expect(again.seqs).toEqual(range(lastSeen + 1, lastSeen + 9));
    again.close();
  });

  it('never skips or repeats a ball for fans who join in the middle of play', async () => {
    const start = server.container.match.lastSeq;
    const bowling = server.bowl(60);
    const fans = await Promise.all(
      Array.from({ length: 40 }, async (_, i) => {
        await new Promise((resolve) => setTimeout(resolve, i * 3));
        return watch(server.address, start);
      }),
    );
    await bowling;
    for (const fan of fans) {
      await waitFor(() => fan.seqs.at(-1) === start + 60);
      expect(fan.seqs).toEqual(range(start + 1, start + 60));
      fan.close();
    }
  });

  it('treats a missing or odd sequence number as "live only"', async () => {
    for (const since of ['', 'undefined', 'null', '1.5']) {
      const fan = await watch(server.address, since);
      const { lastSeq } = server.container.match;
      await server.bowl(1);
      await waitFor(() => fan.seqs.length > 0);
      expect(fan.seqs).toEqual([lastSeq + 1]);
      fan.close();
    }
  });

  it('starts over when a fan is ahead of the server', async () => {
    const fan = await watch(server.address, 999_999);
    await waitFor(() => fan.seqs.at(-1) === server.container.match.lastSeq);
    expect(fan.ofType('resync')).toHaveLength(1);
    fan.close();
  });

  it('refuses unknown matches and paths', async () => {
    await expect(watch(server.address, 0, 'nope')).rejects.toThrow('404');
  });

  it('counts the fans who are watching', async () => {
    const fan = await watch(server.address);
    const shown = await waitFor(() => fan.ofType('viewers').at(-1), 8_000);
    expect(shown.count).toBeGreaterThan(0);
    fan.close();
  });
});

describe('looping forever', () => {
  it('starts the next match without a break and keeps counting', async () => {
    const server = await startServer();
    const fan = await watch(server.address);
    const last = await server.bowlUntil(() => server.container.match.state.fixture.number === 2);
    const [first] = await server.bowl();
    expect(first).toMatchObject({ seq: last.seq + 1, fixture: 2, innings: 1, over: 0, ball: 1 });

    await waitFor(() => fan.seqs.at(-1) === first!.seq);
    expect(fan.seqs).toEqual(range(1, first!.seq));
    expect(fan.ofType('result')).toHaveLength(1);
    expect(fan.ofType('fixture')[0]!.fixture.number).toBe(2);

    const { body } = await server.get('/api/matches');
    const finished = body.matches.find((m: { status: string }) => m.status === 'finished');
    expect(finished).toMatchObject({ id: 'demo-1', result: expect.any(String) });
    const archived = await server.get('/api/matches/demo-1');
    expect(archived.body.balls).toHaveLength(last.seq);
    expect(archived.body.state.result.text).toBe(finished.result);
    fan.close();
    await server.close();
  });

  it('always has balls to show, also in the seconds before the first one of a new match', async () => {
    const server = await startServer();
    const last = await server.bowlUntil(() => server.container.match.state.fixture.number === 2);
    const startingOver = async () => {
      const { body } = await server.get('/api/matches/demo/balls?since=999999');
      return body.balls.map((b: Ball) => b.seq);
    };
    expect(await startingOver()).toEqual(range(1, last.seq));
    const fan = await watch(server.address, 999_999);

    const [first] = await server.bowl();
    expect(await startingOver()).toEqual([first!.seq]);
    await waitFor(() => fan.seqs.at(-1) === first!.seq);
    expect(fan.seqs).toEqual(range(1, first!.seq));
    fan.close();
    await server.close();
  });

  it('continues exactly where it stopped after a restart', async () => {
    const database = await openTestDatabase();
    const before = await startServer({ database });
    await before.bowl(300);
    const { state } = before.container.match;
    await before.close();

    const after = await startServer({ database });
    expect(after.container.match.state).toEqual(state);
    const [next] = await after.bowl();
    expect(next!.seq).toBe(301);

    // Balls from before the restart, some of them older than what is kept in memory.
    const fan = await watch(after.address, 5);
    await waitFor(() => fan.seqs.at(-1) === 301);
    expect(fan.seqs).toEqual(range(6, 301));
    fan.close();
    await after.close();
    await database.close();
  });
});

describe('replay limits', () => {
  it('starts from the current match when a fan is thousands of balls behind', () => {
    const fixture = { number: 9, teams: [{ lineup: ['A', 'B'] }, { lineup: ['C', 'D'] }] };
    const match = new LiveMatch('demo', fixture as never, {
      previous: [],
      current: [],
      lastSeq: 5000,
    });
    expect(match.planReplay(4990)).toEqual({ after: 4990, resync: null });
    expect(match.planReplay(3000)).toEqual({ after: 3000, resync: null });
    expect(match.planReplay(0)).toMatchObject({ after: 5000, resync: expect.any(String) });

    // The same after a restart between two matches: the finished one is all there is.
    const previous = range(4761, 5000).map((seq) => ({ seq })) as Ball[];
    const waiting = new LiveMatch('demo', fixture as never, {
      previous,
      current: [],
      lastSeq: 5000,
    });
    expect(waiting.planReplay(0)).toMatchObject({ after: 4760, resync: expect.any(String) });
  });
});
