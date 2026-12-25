import type { InningsSummary } from '@krikbuzz/shared';
import { describe, expect, it } from 'vitest';
import { fromSnapshot, receive, type LiveData } from '@/features/live/live-data';
import { fixture, Game } from './support/game';

/** What a fan has right after opening the page in the middle of this game. */
const joined = ({ state, balls }: Game): LiveData =>
  fromSnapshot(
    { state, balls: [...balls], summaries: [], viewers: 3, reactions: {}, cheers: [0, 0] },
    null,
  );

const expectFresh = (result: LiveData | 'stale'): LiveData => {
  if (result === 'stale') throw new Error('Expected the message to fit');
  return result;
};

const story = (change: Partial<InningsSummary> = {}): InningsSummary => ({
  fixture: 1,
  innings: 1,
  headline: 'Agra set 121',
  body: '',
  highlights: [],
  writtenBy: 'auto',
  ...change,
});

describe('balls', () => {
  it('adds the next ball to the score and to the list', () => {
    const game = new Game();
    game.bowl({ batRuns: 1 });
    const before = joined(game);
    const ball = game.bowl({ batRuns: 4 });

    const after = expectFresh(receive(before, ball));

    expect(after.match).toEqual(game.state);
    expect(after.match.innings[0]!.runs).toBe(5);
    expect(after.balls.map((b) => b.seq)).toEqual([1, 2]);
  });

  it('ignores a ball it already has, so a replay after a reconnect counts nothing twice', () => {
    const game = new Game();
    const first = game.bowl({ batRuns: 6 });
    const data = joined(game);
    expect(receive(data, first)).toBe(data);
  });

  it('asks for a fresh start when a ball is missing in between', () => {
    const game = new Game();
    const data = joined(game);
    game.bowl();
    expect(receive(data, game.bowl())).toBe('stale');
  });

  it('asks for a fresh start when a ball belongs to a game it has not seen begin', () => {
    const data = joined(new Game(1));
    expect(receive(data, new Game(2).bowl())).toBe('stale');
  });

  it('asks for a fresh start when the server says it was away for too long', () => {
    const data = joined(new Game());
    expect(receive(data, { type: 'resync', reason: 'gap', fromSeq: 90 })).toBe('stale');
  });
});

describe('big moments', () => {
  const momentAfter = (game: Game, bowl: () => ReturnType<Game['bowl']>) => {
    const before = joined(game);
    return expectFresh(receive(before, bowl())).moment;
  };

  it('celebrates fours, sixes and wickets, but not an ordinary run', () => {
    const game = new Game();
    expect(momentAfter(game, () => game.bowl({ batRuns: 1 }))).toBeNull();
    expect(momentAfter(game, () => game.bowl({ batRuns: 4 }))).toMatchObject({ kind: 'four' });
    expect(momentAfter(game, () => game.bowl({ batRuns: 6 }))).toMatchObject({ kind: 'six' });
    expect(momentAfter(game, () => game.wicket())).toMatchObject({
      kind: 'wicket',
      detail: 'Player2 10 (3)',
    });
  });

  it('puts a fifty above the six that brought it up', () => {
    const game = new Game();
    // Sixes keep the same batter on strike until the over ends, and then the other one bats.
    game.repeat(6, { batRuns: 6 });
    game.repeat(6);
    game.repeat(2, { batRuns: 6 });
    expect(momentAfter(game, () => game.bowl({ batRuns: 6 }))).toMatchObject({
      kind: 'fifty',
      detail: 'Player1, off 9 balls',
    });
  });

  it('applies missed balls without any fanfare', () => {
    const game = new Game();
    const data = joined(game);
    const missed = game.bowl({ batRuns: 6 });
    const back = expectFresh(
      receive(data, { type: 'hello', matchId: 'demo', lastSeq: missed.seq, viewers: 9 }),
    );
    const caughtUp = expectFresh(receive(back, missed));
    expect(caughtUp.viewers).toBe(9);
    expect(caughtUp.match.innings[0]!.runs).toBe(6);
    expect(caughtUp.moment).toBeNull();

    expect(expectFresh(receive(caughtUp, game.bowl({ batRuns: 6 }))).moment?.kind).toBe('six');
  });
});

describe('the end of a game', () => {
  /** Agra make 120, Bhopal are bowled out for 0. */
  const playedOut = () => {
    const game = new Game();
    game.repeat(120, { batRuns: 1 });
    for (let i = 0; i < 9; i++) game.wicket();
    const data = joined(game);
    return { game, data: expectFresh(receive(data, game.wicket())) };
  };

  it('keeps the finished game on screen when the next one starts', () => {
    const { game, data } = playedOut();
    expect(data.match.result?.winner).toBe('AAA');

    const next = expectFresh(receive(data, { type: 'fixture', fixture: fixture(2) }));

    expect(next.match.fixture.number).toBe(2);
    expect(next.match.lastSeq).toBe(game.state.lastSeq);
    expect(next.balls).toEqual([]);
    expect(next.finished?.state.result?.text).toBe(game.state.result?.text);
    expect(receive(next, new Game(2, game.state.lastSeq).bowl())).not.toBe('stale');
  });

  it('files a late summary with the game it belongs to', () => {
    const { data } = playedOut();
    const next = expectFresh(receive(data, { type: 'fixture', fixture: fixture(2) }));
    const late = expectFresh(
      receive(next, { type: 'summary', summary: story({ innings: 2, writtenBy: 'ai' }) }),
    );
    expect(late.summaries).toEqual([]);
    expect(late.finished?.summaries).toHaveLength(1);
  });
});

it('replaces the first version of a summary and of the commentary with the better one', () => {
  const game = new Game();
  game.repeat(2);
  let data = joined(game);
  data = expectFresh(receive(data, { type: 'summary', summary: story() }));
  data = expectFresh(
    receive(data, { type: 'summary', summary: story({ headline: 'New', writtenBy: 'ai' }) }),
  );
  data = expectFresh(receive(data, { type: 'commentary', lines: [{ seq: 2, text: 'Lovely.' }] }));

  expect(data.summaries.map((s) => s.headline)).toEqual(['New']);
  expect(data.balls.map((b) => [b.commentary, b.commentaryBy])).toEqual([
    ['A ball.', 'auto'],
    ['Lovely.', 'ai'],
  ]);
});
