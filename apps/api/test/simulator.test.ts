import {
  applyBall,
  currentInnings,
  extrasTotal,
  startMatch,
  type Delivery,
  type Fixture,
  type FixtureTeam,
  type InningsState,
  type MatchState,
} from '@krikbuzz/shared';
import { describe, expect, it } from 'vitest';
import { CLASSICS } from '../src/classics';
import { nextDelivery } from '../src/simulator/engine';
import { seededRng, type Rng } from '../src/simulator/rng';
import { classicFor, createFixture } from '../src/simulator/schedule';

function play(fixture: Fixture, rng: Rng) {
  let state: MatchState = startMatch(fixture);
  const balls: Delivery[] = [];
  while (!state.result) {
    const delivery = nextDelivery(state, rng);
    balls.push(delivery);
    state = applyBall(state, { ...delivery, seq: state.lastSeq + 1 });
    if (balls.length > 400) throw new Error('This match never ends');
  }
  return { state, balls };
}

function simulate(seed: number) {
  const rng = seededRng(seed);
  return play(createFixture('demo', seed, rng), rng);
}

const MATCHES = Array.from({ length: 300 }, (_, i) => simulate(i + 1));
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

describe('300 simulated matches', () => {
  it('always adds up', () => {
    const check = (innings: InningsState) => {
      const bat = sum(innings.batters.map((b) => b.runs));
      const { byes, legByes } = innings.extras;
      expect(bat + extrasTotal(innings.extras)).toBe(innings.runs);
      expect(sum(innings.overs.map((o) => o.runs))).toBe(innings.runs);
      expect(sum(innings.bowlers.map((b) => b.runs)) + byes + legByes).toBe(innings.runs);
      expect(sum(innings.bowlers.map((b) => b.legalBalls))).toBe(innings.legalBalls);
      expect(sum(innings.partnerships.map((p) => p.runs))).toBe(innings.runs);
      expect(innings.falls).toHaveLength(innings.wickets);
      expect(innings.batters.filter((b) => b.dismissal)).toHaveLength(innings.wickets);
    };
    MATCHES.forEach(({ state }) => state.innings.forEach(check));
  });

  it('follows the bowling rules', () => {
    for (const { state } of MATCHES) {
      for (const innings of state.innings) {
        expect(innings.legalBalls).toBeLessThanOrEqual(120);
        innings.overs.forEach((over, i) => {
          expect(over.over).toBe(i);
          if (i > 0) expect(over.bowler).not.toBe(innings.overs[i - 1]!.bowler);
        });
        for (const { name } of innings.bowlers) {
          const overs = innings.overs.filter((o) => o.bowler === name).length;
          expect(overs).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it('never takes a wicket off a free hit, except a run out', () => {
    for (const { balls } of MATCHES) {
      balls.forEach((ball, i) => {
        if (balls[i - 1]?.extraType === 'noball' && ball.wicket) {
          expect(ball.wicket.kind).toBe('run out');
        }
      });
    }
  });

  it('produces believable T20 scores', () => {
    const first = MATCHES.map(({ state }) => state.innings[0]!);
    const average = sum(first.map((i) => i.runs)) / first.length;
    const wickets = sum(first.map((i) => i.wickets)) / first.length;
    expect(average).toBeGreaterThan(145);
    expect(average).toBeLessThan(185);
    expect(wickets).toBeGreaterThan(4);
    expect(wickets).toBeLessThan(8);

    const chases = MATCHES.filter(
      ({ state }) => state.result!.winner === state.fixture.teams[1].code,
    );
    expect(chases.length / MATCHES.length).toBeGreaterThan(0.3);
    expect(chases.length / MATCHES.length).toBeLessThan(0.7);
  });

  it('replays the same match from the same seed', () => {
    expect(simulate(7).balls).toEqual(simulate(7).balls);
  });
});

it('finishes a game whose players have been renamed since it began', () => {
  const rng = seededRng(5);
  const fixture = createFixture('demo', 1, rng);
  const before = (name: string) => `Old ${name}`;
  const [first, second] = fixture.teams.map((team): FixtureTeam => ({
    ...team,
    lineup: team.lineup.map(before),
    keeper: before(team.keeper),
  }));
  const { state } = play({ ...fixture, teams: [first!, second!] }, rng);
  expect(state.result).not.toBeNull();
});

describe('admin outcomes', () => {
  it.each([
    ['six', { batRuns: 6 }],
    ['four', { batRuns: 4 }],
    ['single', { batRuns: 1 }],
    ['dot', { batRuns: 0, extraType: null, wicket: null }],
    ['wide', { extraType: 'wide' }],
    ['noball', { extraType: 'noball' }],
  ] as const)('can force a %s', (outcome, expected) => {
    const rng = seededRng(3);
    const state = startMatch(createFixture('demo', 1, rng));
    expect(nextDelivery(state, rng, outcome)).toMatchObject(expected);
  });

  it('can force a wicket', () => {
    const rng = seededRng(3);
    const state = startMatch(createFixture('demo', 1, rng));
    const delivery = nextDelivery(state, rng, 'wicket');
    expect(delivery.wicket).not.toBeNull();
    expect([currentInnings(state).striker, currentInnings(state).nonStriker]).toContain(
      delivery.wicket!.player,
    );
  });
});

describe('schedule', () => {
  it('plays every real match once before it starts again', () => {
    const round = CLASSICS.map((_, i) => classicFor(i + 1).id);
    expect(new Set(round).size).toBe(CLASSICS.length);
    expect(classicFor(CLASSICS.length + 1)).toBe(classicFor(1));
  });

  it('takes the teams and the ground from the real match, but not the toss', () => {
    const rng = seededRng(11);
    const tosses = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const { teams, toss, venue, classic } = createFixture('demo', 1, rng);
      expect(teams.map((team) => team.code).sort()).toEqual(['CSK', 'MI']);
      expect(venue).toBe(CLASSICS[0]!.venue);
      expect(classic).toMatchObject({ id: CLASSICS[0]!.id, mode: 'again' });
      tosses.add(`${toss.wonBy} ${toss.chose}`);
      const batsFirst =
        toss.chose === 'bat' ? toss.wonBy : ['CSK', 'MI'].find((c) => c !== toss.wonBy);
      expect(teams[0].code).toBe(batsFirst);
    }
    expect(tosses.size).toBe(4);
  });
});
