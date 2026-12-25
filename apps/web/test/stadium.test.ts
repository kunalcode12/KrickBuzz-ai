import type { BallDetail, Delivery, WicketKind } from '@krikbuzz/shared';
import { describe, expect, it } from 'vitest';
import { DIRECTIONS } from '@/features/scoreboard/regions';
import {
  ballAt,
  DEAD_BALL,
  fieldFor,
  LONGEST_WAIT,
  planFor,
  RELEASE,
  ROPE,
  STUMPS,
  type Plan,
} from '@/features/stadium/plan';
import type { Figure } from '@/features/stadium/figure';
import { cast, kitsFor, type Cast, type Moment, type Pair } from '@/features/stadium/players';
import { LIVE_PACE, SECONDS_BETWEEN, Timing } from '@/features/stadium/timing';
import { Game } from './support/game';

const LENGTHS = ['Yorker', 'Full', 'Good length', 'Short of a length', 'Short'];
const REGIONS = Object.keys(DIRECTIONS);

const detail = (change: Partial<BallDetail> = {}): BallDetail => ({
  length: 'Full',
  line: 'outside off',
  shot: 'driven',
  region: 'cover',
  ...change,
});

/** The plan for one ball that is bowled to the first batter of a new match. */
function bowl(change: Partial<Delivery>): Plan {
  return planFor(new Game().bowl(change));
}

function out(kind: WicketKind, change: Partial<Delivery> = {}): Plan {
  const game = new Game();
  return planFor(
    game.bowl({ wicket: { kind, player: game.state.innings[0]!.striker! }, ...change }),
  );
}

const fromTheMiddle = ({ x, z }: { x: number; z: number }) => Math.hypot(x, z);
const last = (plan: Plan) => plan.path.at(-1)!;

/** Every kind of ball there is, to every part of the ground. */
function everything(): Plan[] {
  const plans: Plan[] = [];
  for (const region of [...REGIONS, 'the pitch', 'the keeper', 'behind the stumps', 'the bowler']) {
    for (const length of LENGTHS) {
      const how = detail({ region, length });
      for (const batRuns of [0, 1, 2, 3, 4, 5, 6]) plans.push(bowl({ batRuns, detail: how }));
      for (const extras of [1, 2, 5])
        plans.push(bowl({ extras, extraType: 'wide', detail: { ...how, shot: 'left alone' } }));
      plans.push(bowl({ extras: 4, extraType: 'legbye', detail: { ...how, shot: 'missed' } }));
      for (const kind of ['bowled', 'caught', 'lbw', 'stumped', 'run out', 'hit wicket'] as const)
        plans.push(out(kind, { detail: how }));
    }
  }
  return plans;
}

/** Balls that make everybody on the field do everything they can do. */
function someOfEach(): Plan[] {
  const run = new Game();
  const player = run.state.innings[0]!.nonStriker!;
  const plans = [
    planFor(run.bowl({ batRuns: 1, wicket: { kind: 'run out', player } })),
    bowl({ extras: 1, extraType: 'wide', detail: detail({ shot: 'left alone' }) }),
    bowl({ extras: 4, extraType: 'legbye', detail: detail({ shot: 'missed' }) }),
    ...(['bowled', 'lbw', 'stumped', 'hit wicket', 'run out'] as const).map((kind) => out(kind)),
    ...['the keeper', 'the bowler'].map((region) => out('caught', { detail: detail({ region }) })),
  ];
  for (const region of ['cover', 'long-on', 'deep midwicket', 'backward point', 'fine leg']) {
    const how = detail({ region, shot: 'lofted' });
    plans.push(out('caught', { detail: how }));
    for (const batRuns of [0, 1, 2, 3, 4, 6]) plans.push(bowl({ batRuns, detail: how }));
  }
  return plans;
}

describe('the way of the ball', () => {
  it('has no gaps, from the hand of the bowler to the end', () => {
    for (const { path } of everything()) {
      expect(path[0]!.start).toBe(RELEASE);
      for (const [i, leg] of path.entries()) {
        expect(leg.end).toBeGreaterThan(leg.start);
        expect(leg.to.y).toBeGreaterThan(0);
        const next = path[i + 1];
        if (next) expect([next.from, next.start]).toEqual([leg.to, leg.end]);
      }
    }
  });

  it('never keeps the score waiting for long, and never tells before the bat is there', () => {
    for (const plan of everything()) {
      expect(plan.decided).toBeLessThanOrEqual(LONGEST_WAIT);
      expect(plan.decided).toBeGreaterThan(plan.contact);
      expect(plan.settled).toBeGreaterThanOrEqual(plan.decided);
    }
  });

  it('clears the rope for a six and rolls over it for a four', () => {
    for (const region of REGIONS) {
      const six = bowl({ batRuns: 6, detail: detail({ region, shot: 'lofted' }) });
      expect(fromTheMiddle(last(six).to)).toBeCloseTo(ROPE + 14, 5);
      let height = 0;
      for (let time = six.contact; time < last(six).end; time += 0.01) {
        const ball = ballAt(six.path, time);
        if (fromTheMiddle(ball) < ROPE) height = ball.y;
      }
      expect(height).toBeGreaterThan(6);

      const four = bowl({ batRuns: 4, detail: detail({ region }) });
      expect(fromTheMiddle(last(four).to)).toBeCloseTo(ROPE + 2.6, 5);
      expect(ballAt(four.path, four.settled).y).toBeLessThan(1);
      expect(fromTheMiddle(ballAt(four.path, four.settled))).toBeGreaterThan(ROPE);
    }
  });

  it("ends in the crowd, on the grass or in somebody's hands, but never in mid-air", () => {
    for (const plan of everything())
      if (!plan.isBoundary && last(plan).to.y > 0.2) expect(plan.holder).not.toBeNull();
    expect(bowl({ batRuns: 0 }).holder).toBe('bowler');
    expect(bowl({ batRuns: 1 }).holder).toBe('keeper');
    expect(out('caught').holder).toBe('fielder');
  });

  it('stays inside the rope when the batters have to run', () => {
    for (const region of REGIONS) {
      for (const batRuns of [1, 2, 3]) {
        const plan = bowl({ batRuns, detail: detail({ region }) });
        const { to, at } = plan.fielder!;
        expect(fromTheMiddle(to)).toBeLessThan(ROPE);
        expect(ballAt(plan.path, at)).toMatchObject({ x: to.x, z: to.z });
        expect(plan.runs).toBe(batRuns);
        expect(last(plan).end).toBeLessThan(DEAD_BALL);
      }
    }
  });

  it('ends in the hands of the nearest fielder for a catch', () => {
    const plan = out('caught', { detail: detail({ region: 'deep midwicket', shot: 'pulled' }) });
    const { to, end } = last(plan);
    const steps = fieldFor(false).map((place) => Math.hypot(place.x - to.x, place.z - to.z));
    expect(plan.fielder).toMatchObject({ at: end, index: steps.indexOf(Math.min(...steps)) });
    expect(to.y).toBeGreaterThan(1.5);
    expect(plan.settled).toBeGreaterThan(end);
  });
});

describe('the people on the field', () => {
  it('stand inside the rope', () => {
    for (const place of [...fieldFor(false), ...fieldFor(true)])
      expect(fromTheMiddle(place)).toBeLessThan(ROPE - 2);
  });

  it('mirrors everything for a left-hander', () => {
    const cover = detail({ region: 'cover' });
    const right = bowl({ batter: 'Virat Kohli', batRuns: 4, detail: cover });
    const left = bowl({ batter: 'Chris Gayle', batRuns: 4, detail: cover });
    expect([right.leftHanded, left.leftHanded]).toEqual([false, true]);
    expect(last(right).to.x).toBeLessThan(0);
    expect(last(left).to.x).toBeCloseTo(-last(right).to.x, 5);
    expect(last(left).to.z).toBeCloseTo(last(right).to.z, 5);
  });

  it('knocks over the right stumps', () => {
    expect(out('bowled').stumps!.end).toBe('batter');
    expect(out('lbw').stumps).toBeNull();
    expect(out('run out', { batRuns: 1 })).toMatchObject({
      out: 'striker',
      runs: 2,
      stumps: { end: 'bowler' },
    });
    const game = new Game();
    const player = game.state.innings[0]!.nonStriker!;
    const other = planFor(game.bowl({ wicket: { kind: 'run out', player } }));
    expect(other).toMatchObject({ out: 'nonStriker', stumps: { end: 'batter' } });
    expect(ballAt(other.path, other.stumps!.at).z).toBeCloseTo(-STUMPS, 5);
  });

  it('has the umpire say what the scorers need to know', () => {
    expect(bowl({ batRuns: 6 }).signal).toBe('six');
    expect(bowl({ batRuns: 4, extras: 1, extraType: 'noball' }).signal).toBe('noball');
    expect(bowl({ extras: 1, extraType: 'wide' }).signal).toBe('wide');
    expect(out('lbw').signal).toBe('out');
    expect(out('bowled').signal).toBe('none');
    expect(bowl({ batRuns: 1 }).signal).toBe('none');
  });
});

describe('the players', () => {
  const kits = kitsFor([1, 0, 0], [0, 0, 1]);
  const next: Pair = { leftHanded: true, leftArm: false, style: 'spin' };
  const pairOf = ({ leftHanded, leftArm, style }: Plan): Pair => ({ leftHanded, leftArm, style });

  it('all have a place on the ground at every moment of every ball', () => {
    const plans = [null, ...everything().filter((_, i) => i % 7 === 0)];
    for (const plan of plans)
      for (const time of [0, 0.1, 0.3, 0.5, 0.9, 1.6, 2.1, 2.3, 3]) {
        const { figures } = cast(
          { plan, time, runUp: 0, next, isMilestone: false, size: 1, before: null },
          kits,
        );
        for (const { x, z, turn } of figures) {
          expect([x, z, turn].every(Number.isFinite)).toBe(true);
          expect(fromTheMiddle({ x, z })).toBeLessThan(ROPE + 8);
        }
      }
  });

  /** Everybody on the field, picture by picture, for a ball and the start of the one after it. */
  function* pictures(plan: Plan, next: Pair, untilNext: number, isMilestone = false) {
    const timing = new Timing();
    const following: Plan = { ...bowl({ batRuns: 1 }), ...next };
    let moment: Moment = { plan, time: 0, runUp: 1, next, isMilestone, size: 1, before: null };
    timing.start();
    timing.expect(SECONDS_BETWEEN, LIVE_PACE);
    for (let real = 0; real < untilNext + 0.5; real += 1 / 60) {
      moment = { ...moment, time: timing.time, runUp: timing.runUp };
      if (real >= untilNext && moment.plan === plan) {
        timing.start();
        timing.expect(SECONDS_BETWEEN, LIVE_PACE);
        const before = { ...moment, before: null };
        moment = { ...moment, plan: following, time: 0, isMilestone: false, before };
      }
      yield { moment, ...cast(moment, kits) };
      timing.move(1 / 60);
    }
  }

  it('have the bowler at the crease when the next live ball comes', () => {
    const plan = bowl({ batRuns: 1 });
    const all = [...pictures(plan, pairOf(plan), 2.5)];
    const { before } = all.at(-1)!.moment;
    expect(before!.runUp).toBeGreaterThan(0.95);
  });

  /** The longest way anybody gets from one picture to the next. */
  function longestStep(all: Iterable<Cast>): number {
    let longest = 0;
    let last: Figure[] | null = null;
    for (const { figures } of all) {
      for (const { kit, x, z, size } of figures) {
        // Whoever comes in or goes off is small at first.
        if (!last || size < 0.5) continue;
        const ways = last.filter((f) => f.kit === kit).map((f) => Math.hypot(f.x - x, f.z - z));
        longest = Math.max(longest, Math.min(...ways));
      }
      last = figures;
    }
    return longest;
  }

  it('run and never jump, not even when the next ball comes early', () => {
    const surprise: Pair = { leftHanded: true, leftArm: true, style: 'spin' };
    for (const plan of someOfEach())
      for (const next of [pairOf(plan), surprise]) {
        expect(longestStep(pictures(plan, next, 2.5))).toBeLessThan(2);
        expect(longestStep(pictures(plan, next, 2.5, true))).toBeLessThan(2);
        expect(longestStep(pictures(plan, next, 1.9))).toBeLessThan(4);
      }
  });

  it('are eleven in the field, two with a bat, and two umpires', () => {
    const plan = bowl({ batRuns: 1 });
    const { figures } = cast(
      { plan, time: 0.2, runUp: 0, next, isMilestone: false, size: 1, before: null },
      kits,
    );
    const wearing = (kit: unknown) => figures.filter((figure) => figure.kit === kit).length;
    expect(wearing(kits.fielder) + wearing(kits.keeper)).toBe(11);
    expect(wearing(kits.batter)).toBe(2);
    expect(wearing(kits.umpire)).toBe(2);
  });
});
