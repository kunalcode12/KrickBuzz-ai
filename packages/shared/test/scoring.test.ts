import { describe, expect, it } from 'vitest';
import {
  applyBall,
  applyDelivery,
  chaseOf,
  currentInnings,
  extrasTotal,
  formatOvers,
  hasStarted,
  nextOver,
  runRate,
  startInnings,
  startMatch,
  type Delivery,
  type Fixture,
  type FixtureTeam,
  type InningsState,
  type MatchState,
} from '../src';

const team = (code: string): FixtureTeam => ({
  code,
  name: `${code} Club`,
  city: code,
  colour: 'coral',
  lineup: Array.from({ length: 11 }, (_, i) => `${code} P${i + 1}`),
  keeper: `${code} P5`,
});

const home = team('AAA');
const away = team('BBB');

const fixture: Fixture = {
  matchId: 'demo',
  number: 1,
  teams: [home, away],
  toss: { wonBy: 'AAA', chose: 'bat' },
  venue: 'Test Ground',
  startedAt: '2026-01-01T00:00:00.000Z',
};

/** Builds the next delivery from the state, so tests only say what is different about it. */
function deliver(innings: InningsState, change: Partial<Delivery> = {}): Delivery {
  const over = Math.floor(innings.legalBalls / 6);
  return {
    fixture: 1,
    innings: innings.number,
    over,
    ball: (innings.legalBalls % 6) + 1,
    batter: innings.striker!,
    nonStriker: innings.nonStriker!,
    bowler: innings.bowling.lineup[10 - (over % 2)]!,
    batRuns: 0,
    extras: 0,
    extraType: null,
    wicket: null,
    detail: { length: 'Full', line: 'on the stumps', shot: 'driven', region: 'cover' },
    ...change,
  };
}

const play = (innings: InningsState, ...balls: Partial<Delivery>[]) =>
  balls.reduce<InningsState>((state, ball) => applyDelivery(state, deliver(state, ball)), innings);

const fresh = () => startInnings(1, home, away, null);
const batter = (innings: InningsState, n: number) =>
  innings.batters.find((b) => b.name === `AAA P${n}`)!;

describe('overs and run rate', () => {
  it('formats legal balls as overs', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(87)).toBe('14.3');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('works out run rate from legal balls', () => {
    expect(runRate(124, 87)).toBe(8.55);
    expect(runRate(10, 0)).toBe(0);
  });

  it('does not count wides and no-balls towards the over', () => {
    const innings = play(
      fresh(),
      { batRuns: 1 },
      { extras: 1, extraType: 'wide' },
      { extras: 1, extraType: 'noball', batRuns: 4 },
      { batRuns: 2 },
    );
    expect(innings.runs).toBe(9);
    expect(formatOvers(innings.legalBalls)).toBe('0.2');
    expect(innings.overs).toHaveLength(1);
    expect(innings.overs[0]!.balls.map((b) => b.label)).toEqual(['1', 'wd', '4nb', '2']);
  });
});

describe('strike', () => {
  it('changes on odd runs and stays on even ones', () => {
    expect(play(fresh(), { batRuns: 1 }).striker).toBe('AAA P2');
    expect(play(fresh(), { batRuns: 2 }).striker).toBe('AAA P1');
    expect(play(fresh(), { batRuns: 4 }).striker).toBe('AAA P1');
  });

  it('changes at the end of an over', () => {
    const innings = play(fresh(), {}, {}, {}, {}, {}, {});
    expect(innings.legalBalls).toBe(6);
    expect(innings.striker).toBe('AAA P2');
  });

  it('keeps the same batter on strike after a single off the last ball', () => {
    expect(play(fresh(), {}, {}, {}, {}, {}, { batRuns: 1 }).striker).toBe('AAA P1');
  });

  it('ignores the penalty run on a wide but counts the ones that were run', () => {
    expect(play(fresh(), { extras: 1, extraType: 'wide' }).striker).toBe('AAA P1');
    expect(play(fresh(), { extras: 2, extraType: 'wide' }).striker).toBe('AAA P2');
  });
});

describe('batting and bowling figures', () => {
  it('charges wides to the bowler and not to the batter', () => {
    const innings = play(fresh(), { extras: 1, extraType: 'wide' });
    expect(batter(innings, 1)).toMatchObject({ runs: 0, balls: 0 });
    expect(innings.bowlers[0]).toMatchObject({ runs: 1, legalBalls: 0, wides: 1 });
  });

  it('leaves byes and leg byes off the bowler, so the over can still be a maiden', () => {
    const innings = play(fresh(), { extras: 1, extraType: 'legbye' }, {}, {}, {}, {}, {});
    expect(innings.runs).toBe(1);
    expect(innings.bowlers[0]).toMatchObject({ runs: 0, maidens: 1, dots: 5 });
    expect(batter(innings, 1).balls + batter(innings, 2).balls).toBe(6);
  });

  it('adds up fours, sixes and extras', () => {
    const innings = play(fresh(), { batRuns: 4 }, { batRuns: 6 }, { extras: 4, extraType: 'bye' });
    expect(batter(innings, 1)).toMatchObject({ runs: 10, balls: 3, fours: 1, sixes: 1 });
    expect(extrasTotal(innings.extras)).toBe(4);
  });
});

describe('wickets', () => {
  it('sends in the next batter on strike and records the fall', () => {
    const innings = play(
      fresh(),
      { batRuns: 4 },
      { wicket: { kind: 'caught', player: 'AAA P1', fielder: 'BBB P3' } },
    );
    expect(innings.wickets).toBe(1);
    expect(innings.striker).toBe('AAA P3');
    expect(batter(innings, 1).dismissal).toBe('c P3 b P11');
    expect(innings.falls[0]).toEqual({ wicket: 1, player: 'AAA P1', runs: 4, overs: '0.2' });
    expect(innings.partnerships.at(-1)!.batters).toEqual(['AAA P2', 'AAA P3']);
  });

  it('does not credit the bowler with a run out', () => {
    const innings = play(fresh(), {
      wicket: { kind: 'run out', player: 'AAA P2', fielder: 'BBB P4' },
    });
    expect(innings.bowlers[0]!.wickets).toBe(0);
    expect(innings.nonStriker).toBe('AAA P3');
  });

  it('closes the innings when ten are out', () => {
    let innings = fresh();
    for (let i = 0; i < 10; i++) {
      innings = play(innings, { wicket: { kind: 'bowled', player: innings.striker! } });
    }
    expect(innings.closed).toBe(true);
    expect(innings.batters).toHaveLength(11);
  });
});

describe('free hits', () => {
  it('follows a no-ball and survives a wide', () => {
    const afterNoBall = play(fresh(), { extras: 1, extraType: 'noball' });
    expect(afterNoBall.freeHit).toBe(true);
    const afterWide = play(afterNoBall, { extras: 1, extraType: 'wide' });
    expect(afterWide.freeHit).toBe(true);
    expect(play(afterWide, {}).freeHit).toBe(false);
  });
});

describe('a whole match', () => {
  const run = (state: MatchState, change: Partial<Delivery>): MatchState =>
    applyBall(state, { ...deliver(currentInnings(state), change), seq: state.lastSeq + 1 });

  const playInnings = (state: MatchState, change: Partial<Delivery>, balls: number) => {
    for (let i = 0; i < balls; i++) state = run(state, change);
    return state;
  };

  it('opens the second innings with a target', () => {
    const state = playInnings(startMatch(fixture), { batRuns: 1 }, 120);
    expect(state.innings).toHaveLength(2);
    expect(state.innings[0]!.closed).toBe(true);
    expect(currentInnings(state)).toMatchObject({ number: 2, target: 121, runs: 0 });
    expect(chaseOf(currentInnings(state))).toEqual({
      need: 121,
      ballsLeft: 120,
      requiredRate: 6.05,
    });
  });

  it('ends as soon as the target is reached', () => {
    let state = playInnings(startMatch(fixture), { batRuns: 1 }, 120);
    state = playInnings(state, { batRuns: 4 }, 31);
    expect(state.result).toEqual({ winner: 'BBB', text: 'BBB Club won by 10 wickets' });
    expect(currentInnings(state).legalBalls).toBe(31);
  });

  it('handles a win for the side batting first, and a tie', () => {
    const first = playInnings(startMatch(fixture), { batRuns: 1 }, 120);
    const lost = playInnings(playInnings(first, { batRuns: 1 }, 119), {}, 1);
    expect(lost.result).toEqual({ winner: 'AAA', text: 'AAA Club won by 1 run' });
    expect(playInnings(first, { batRuns: 1 }, 120).result).toEqual({
      winner: null,
      text: 'Match tied',
    });
  });

  it('knows which over can still be predicted', () => {
    let state = startMatch(fixture);
    expect(nextOver(state)).toEqual({ innings: 1, over: 0 });

    state = playInnings(state, {}, 1);
    expect(nextOver(state)).toEqual({ innings: 1, over: 1 });
    expect(hasStarted(state, { innings: 1, over: 0 })).toBe(true);
    expect(hasStarted(state, { innings: 1, over: 1 })).toBe(false);

    state = playInnings(state, {}, 5);
    expect(nextOver(state)).toEqual({ innings: 1, over: 1 });

    state = playInnings(state, {}, 109);
    expect(nextOver(state)).toEqual({ innings: 2, over: 0 });
  });
});
