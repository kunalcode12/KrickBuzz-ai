import { describe, expect, it } from 'vitest';
import { buildEntries, isHighlight, type Entry } from '@/features/commentary/entries';
import { Game } from './support/game';

const describeEntry = (entry: Entry) => {
  if (entry.kind === 'ball') return `${entry.ball.over}.${entry.ball.ball}`;
  if (entry.kind === 'over') return `over ${entry.over.over} for ${entry.over.runs}`;
  return `story of innings ${entry.summary.innings}`;
};

const story = {
  fixture: 1,
  innings: 1 as const,
  headline: '',
  body: '',
  highlights: [],
  writtenBy: 'auto' as const,
};

describe('the commentary', () => {
  it('runs from new to old, with a line above every finished over', () => {
    const game = new Game();
    game.repeat(6, { batRuns: 1 });
    game.repeat(2);
    const entries = buildEntries(game.state, game.balls, []);
    expect(entries.map(describeEntry)).toEqual([
      ...['1.2', '1.1'],
      ...['over 0 for 6', '0.6', '0.5', '0.4', '0.3', '0.2', '0.1'],
    ]);
  });

  it('closes an innings with its story, even when the last over was cut short', () => {
    const game = new Game();
    game.repeat(3);
    for (let i = 0; i < 10; i++) game.wicket();
    game.bowl();
    const entries = buildEntries(game.state, game.balls, [story]);
    expect(entries.slice(0, 4).map(describeEntry)).toEqual([
      '0.1',
      'story of innings 1',
      'over 2 for 0',
      '2.1',
    ]);
  });

  it('gives a wide and the ball that replaces it their own lines', () => {
    const game = new Game();
    game.bowl({ extraType: 'wide', extras: 1 });
    game.bowl();
    const entries = buildEntries(game.state, game.balls, []);
    expect(new Set(entries.map((entry) => entry.key)).size).toBe(2);
    expect(entries.map(describeEntry)).toEqual(['0.1', '0.1']);
  });
});

it('picks wickets, sixes and fifties as highlights', () => {
  const game = new Game();
  game.bowl({ batRuns: 1 });
  game.bowl({ batRuns: 4 });
  game.bowl({ batRuns: 6 });
  game.wicket();
  const highlights = buildEntries(game.state, game.balls, []).filter(isHighlight);
  expect(highlights.map(describeEntry)).toEqual(['0.4', '0.3']);

  const steady = new Game();
  // Thirteen twos and an over at the other end bring up 50 on a two, which is no big hit by itself.
  for (let over = 0; over < 9; over++) steady.repeat(6, { batRuns: over % 2 === 0 ? 2 : 0 });
  const [fifty] = buildEntries(steady.state, steady.balls, []).filter(isHighlight);
  expect(fifty).toMatchObject({ kind: 'ball', milestone: { mark: 50 }, ball: { batRuns: 2 } });
});
