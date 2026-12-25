import { playerInfo, surname, type Recording } from '@krikbuzz/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLASSICS, realMatch, storyOf } from '../src/classics';
import { playMatch } from '../src/classics/recording';
import { deliveriesOf, writeBall } from '../src/classics/scorebook';
import { seededRng } from '../src/simulator/rng';
import { playerNamed } from '../src/simulator/skills';
import { startServer, type TestServer } from './support/server';

describe.each(CLASSICS.map((classic) => [classic.id, classic] as const))('%s', (_, classic) => {
  const { state, balls } = realMatch(classic);

  it('ends the way it really ended', () => {
    expect(state.result!.text).toBe(classic.result);
    expect(state.innings.map((i) => [i.runs, i.wickets, i.legalBalls])).toEqual(
      classic.scores.map((s) => [s.runs, s.wickets, s.legalBalls]),
    );
  });

  it('reads the scorebook and writes the very same one', () => {
    const lines: string[][] = [[], []];
    for (const ball of deliveriesOf(classic, 1)) {
      const overs = lines[ball.innings - 1]!;
      if (overs[ball.over]) overs[ball.over] += `, ${writeBall(ball)}`;
      else overs[ball.over] = `${surname(ball.bowler)}: ${writeBall(ball)}`;
    }
    expect(lines).toEqual(classic.innings);
  });

  it('knows everybody by a name nobody else in the match has', () => {
    const everyone = classic.teams.flatMap((team) => team.lineup);
    expect(new Set(everyone.map(surname)).size).toBe(everyone.length);
    for (const team of classic.teams) {
      expect([11, 12]).toContain(team.lineup.length);
      expect(team.lineup).toContain(team.keeper);
    }
  });

  it('has a photo of everybody on the poster', () => {
    for (const star of classic.stars) expect(playerInfo(star).hasPhoto, star).toBe(true);
  });

  it('has enough bowlers on both sides to be played again', () => {
    for (const { lineup } of classic.teams) {
      expect(lineup.filter((name) => playerNamed(name).bowling > 0).length).toBeGreaterThan(4);
    }
    for (const { bowler } of balls) expect(playerNamed(bowler).bowling).toBeGreaterThan(0);
  });
});

describe('playing one again', () => {
  const [classic] = CLASSICS as [(typeof CLASSICS)[number]];

  it('gives the same match for the same seed and another one for another seed', () => {
    const runs = (seed: number) =>
      playMatch(classic, 'again', seededRng(seed)).balls.map((ball) => ball.runs);
    expect(runs(4)).toEqual(runs(4));
    expect(runs(4)).not.toEqual(runs(5));
  });

  it('tells the real story next to it', () => {
    const story = storyOf(classic);
    expect(story.result).toBe('Mumbai Indians won by 1 run');
    expect(story.teams).toEqual(['MI', 'CSK']);
    expect(story.worms.map((worm) => worm.at(-1))).toEqual([149, 148]);
    expect(story.heroes).toContain('Shane Watson 80 (59)');
  });
});

describe('over HTTP', () => {
  let server: TestServer;
  beforeAll(async () => {
    server = await startServer();
  });
  afterAll(() => server.close());

  it('lists the matches without giving away who won', async () => {
    const { status, body } = await server.get('/api/classics');
    expect(status).toBe(200);
    expect(body.classics).toHaveLength(CLASSICS.length);
    expect(JSON.stringify(body)).not.toMatch(/ won by /);
  });

  it('sends a whole match at once', async () => {
    const { body } = await server.get('/api/classics/wc-2007-ind-eng/recording');
    const { fixture, balls } = body as Recording;
    expect(fixture.classic).toMatchObject({ id: 'wc-2007-ind-eng', mode: 'replay' });
    // The over everybody remembers.
    const over = balls.filter((ball) => ball.innings === 1 && ball.over === 18);
    expect(over.map((ball) => ball.batRuns)).toEqual([6, 6, 6, 6, 6, 6]);
    expect(over.every((ball) => ball.batter === 'Yuvraj Singh')).toBe(true);
  });

  it('sends the same match for the same seed, under the same tag', async () => {
    const path = '/api/classics/ipl-2019-final/recording?mode=again&seed=';
    const tags = await Promise.all(
      [1, 2, 1].map(async (seed) => (await server.get(path + seed)).headers.get('etag')),
    );
    expect(tags[0]).toBe(tags[2]);
    expect(tags[0]).not.toBe(tags[1]);
  });

  it('answers 404 for a match it does not have, and 400 for a mode it does not know', async () => {
    expect((await server.get('/api/classics/nope/recording')).status).toBe(404);
    expect((await server.get('/api/classics/ipl-2019-final/recording?mode=x')).status).toBe(400);
  });
});
