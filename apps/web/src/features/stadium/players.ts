import type { Tint } from './capsules';
import type { Doing, Figure, Kit } from './figure';
import { ballAt, DEAD_BALL, fieldFor, KEEPER_Z, RELEASE, STUMPS, type Plan } from './plan';

/** Who faces the next ball, and how it will be bowled. */
export interface Pair {
  leftHanded: boolean;
  leftArm: boolean;
  style: 'pace' | 'spin';
}

export interface Moment {
  /** The ball that is being played, or the last one. */
  plan: Plan | null;
  /** Seconds since it came in. */
  time: number;
  /** How far the bowler is into the run-up, from 0 to 1. */
  runUp: number;
  next: Pair;
  /** Somebody has just made a fifty or a hundred. */
  isMilestone: boolean;
  size: number;
  /**
   * How things stood when the ball came in. It can come early, and nobody knows who bowls the next
   * over until its first ball is there. Then some have to hurry to their places.
   */
  before: Moment | null;
}

/** Somewhere on the grass. */
interface Spot {
  x: number;
  z: number;
}

interface Place extends Spot {
  turn: number;
  doing: Doing;
  /** Smaller than 1 for somebody who is just coming or going. */
  size?: number;
}

/** Somebody's way through the ball. The same moment always gives the same place. */
type Role = (moment: Moment) => Place;

export interface Kits {
  batter: Kit;
  fielder: Kit;
  keeper: Kit;
  umpire: Kit;
}

const WHITE: Tint = [0.97, 0.97, 0.94];
const INK: Tint = [0.13, 0.135, 0.15];
const BUTTER: Tint = [1, 0.82, 0.41];

const darker = ([r, g, b]: Tint, by: number): Tint => [r * by, g * by, b * by];

export function kitsFor(batting: Tint, bowling: Tint): Kits {
  const batter = { shirt: batting, trousers: darker(batting, 0.72), cap: darker(batting, 0.5) };
  const fielder = { shirt: bowling, trousers: darker(bowling, 0.72), cap: darker(bowling, 0.5) };
  return {
    batter: { ...batter, pads: WHITE, gloves: WHITE, hasBat: true },
    fielder,
    keeper: { ...fielder, pads: WHITE, gloves: BUTTER },
    umpire: { shirt: WHITE, trousers: INK, cap: WHITE },
  };
}

/** The feet of the batter, a step in front of the stumps. */
const CREASE = STUMPS - 1.15;
const AWAY = Math.PI;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const smooth = (part: number) => part * part * (3 - 2 * part);

/** On the way from one place to another. The legs move as fast as the ground goes by. */
function run(from: Spot, to: Spot, part: number, doingThere: Doing, turnThere: number): Place {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const distance = Math.hypot(dx, dz);
  if (part >= 1) return { x: to.x, z: to.z, turn: turnThere, doing: doingThere };
  if (part <= 0) return { x: from.x, z: from.z, turn: turnThere, doing: { is: 'ready' } };
  const along = smooth(part);
  const here = { x: from.x + dx * along, z: from.z + dz * along };
  // Nobody turns around for a step or two.
  if (distance < 1.5) return { ...here, turn: turnThere, doing: doingThere };
  const doing = { is: 'run', stride: along * distance * 2.4 } as const;
  return { ...here, turn: Math.atan2(dx, dz), doing };
}

const at = (x: number, z: number): Spot => ({ x, z });
const STAND: Doing = { is: 'stand' };
const READY: Doing = { is: 'ready' };
const CHEER: Doing = { is: 'cheer' };
const SAD: Doing = { is: 'sad' };

const nearest = <T extends Spot>(to: Spot, all: T[]): T =>
  all.reduce((best, spot) =>
    Math.hypot(spot.x - to.x, spot.z - to.z) < Math.hypot(best.x - to.x, best.z - to.z)
      ? spot
      : best,
  );

/** Which way to turn to look at something. */
const towards = (from: Spot, to: Spot) => Math.atan2(to.x - from.x, to.z - from.z);

/* Where everybody waits for the next ball. */
const armOf = ({ leftArm }: Pair) => (leftArm ? 1 : -1);
const sideOf = ({ leftHanded }: Pair) => (leftHanded ? -1 : 1);
const strikerPlace = (pair: Pair) => at(0.55 * sideOf(pair), -CREASE);
const nonStrikerPlace = (pair: Pair) => at(-1.75 * armOf(pair), CREASE + 0.2);
const keeperPlace = (pair: Pair) => at(-0.35 * sideOf(pair), KEEPER_Z[pair.style]);
const umpirePlace = (pair: Pair) => at(-1.1 * armOf(pair), STUMPS + 2.9);
const markPlace = (pair: Pair) => at(0.95 * armOf(pair), pair.style === 'spin' ? 14 : 18);
const creasePlace = (pair: Pair) => at(0.71 * armOf(pair), STUMPS - 0.7);

/** The first moments of a ball, for everybody who is not where they should be yet. */
const HURRY = 0.32;
/** After it, there is this much time until the next one. */
const GO_BACK = 0.8;

/** After the ball everybody runs back to where they started, instead of simply being there. */
function settle(role: Role, moment: Moment): Place {
  const { plan, time, before } = moment;
  const place = role(moment);
  if (plan && time >= DEAD_BALL) {
    const from = role({ ...moment, time: DEAD_BALL - 0.001 });
    return run(from, place, (time - DEAD_BALL) / GO_BACK, place.doing, place.turn);
  }
  if (!before || time >= HURRY) return place;
  return run(settle(role, before), place, time / HURRY, place.doing, place.turn);
}

/** Waiting at the mark, or on the way in from there. */
function comeIn(pair: Pair, runUp: number): Place {
  const [mark, crease] = [markPlace(pair), creasePlace(pair)];
  const distance = (mark.z - crease.z) * runUp;
  return {
    x: mix(mark.x, crease.x, runUp),
    z: mark.z - distance,
    turn: AWAY,
    doing: runUp > 0 ? { is: 'run', stride: distance * 2.4 } : STAND,
  };
}

function bowler(moment: Moment): Place {
  const { plan, time, runUp, next, before } = moment;
  if (!plan) return comeIn(next, runUp);

  const { out, isBoundary, settled, holder, path } = plan;
  const isThrownBack = holder === 'bowler' && !out;
  const leaves = out
    ? Math.min(settled + 0.9, 1.9)
    : isThrownBack
      ? path.at(-1)!.end + 0.1
      : settled + 0.3;
  if (time >= leaves) {
    // Whoever has to wait or to celebrate starts the next run-up on the way back.
    const isBack = out || isBoundary || isThrownBack ? 2.7 : DEAD_BALL - 0.1;
    const from = bowler({ ...moment, time: leaves - 0.001 });
    const to = comeIn(next, runUp);
    return run(from, to, (time - leaves) / (isBack - leaves), to.doing, AWAY);
  }

  const part = (time - (RELEASE - 0.08)) / 0.16;
  const crease = creasePlace(plan);
  const down = at(crease.x, crease.z - 3.2);
  if (part >= 1.3) {
    if (out && time > settled)
      return run(down, at(-1.2, -2.5), (time - settled) / 0.7, CHEER, AWAY);
    const { to, end } = path.at(-1)!;
    const doing: Doing =
      isThrownBack && time > end - 0.3
        ? { is: 'catch', height: to.y / 1.28 }
        : isBoundary && time > settled
          ? SAD
          : READY;
    return { x: crease.x, z: mix(crease.z, down.z, clamp(part / 3)), turn: AWAY, doing };
  }
  // When the ball comes early, the rest of the way is over in a moment, but never left out.
  const from = before ? bowler(before) : crease;
  const arrived = smooth(clamp(time / RELEASE));
  return {
    x: mix(from.x, crease.x, arrived),
    z: mix(from.z, mix(crease.z, down.z, clamp(part / 3)), arrived),
    turn: AWAY,
    doing: { is: 'bowl', part: clamp(part) },
  };
}

function keeper(moment: Moment): Place {
  const { plan, time, next } = moment;
  const waits = plan === null || time >= DEAD_BALL;
  const home = keeperPlace(waits ? next : plan);
  if (waits || time < plan.contact - 0.06) return { ...home, turn: 0, doing: { is: 'squat' } };

  const { contact, settled } = plan;
  if (plan.out && time > settled) {
    const from = keeper({ ...moment, time: settled });
    return run(from, at(-2.6, -7.5), (time - settled) / 0.7, CHEER, 0);
  }
  const { to, end } = plan.path.at(-1)!;
  if (!plan.isBoundary && to.z < -STUMPS && !plan.fielder) {
    // A step across to where the ball will be, and back again.
    const starts = Math.max(contact - 0.06, end - 0.3);
    const there = Math.min(
      clamp((time - starts) / (end - 0.08 - starts)),
      clamp((end + 0.6 - time) / 0.25),
    );
    const hasIt = time > end - 0.16 && time < end + 0.35;
    return {
      x: mix(home.x, to.x, smooth(there)),
      z: mix(home.z, to.z - 0.5, smooth(there)),
      turn: 0,
      doing: hasIt ? { is: 'catch', height: to.y / 1.28 } : READY,
    };
  }
  // Whoever throws it back throws it to the stumps.
  if (plan.runs > 0 || plan.stumps)
    return run(home, at(0.5, -STUMPS - 1.2), (time - contact - 0.1) / 0.6, READY, 0);
  return { ...home, turn: 0, doing: READY };
}

function umpire({ plan, time, next }: Moment): Place {
  const home = umpirePlace(plan === null || time >= DEAD_BALL ? next : plan);
  if (
    plan === null ||
    plan.signal === 'none' ||
    time < plan.settled - 0.05 ||
    time > DEAD_BALL + 0.35
  )
    return { ...home, turn: AWAY, doing: STAND };
  // Turned to where the camera is, so that everybody can see it.
  const isWatchedFromBehind = plan.shot === 'umpire' || plan.shot === 'behind';
  return {
    ...home,
    turn: isWatchedFromBehind && time < DEAD_BALL ? AWAY : 0,
    doing: { is: 'signal', signal: plan.signal },
  };
}

/** Sprints up and down between the wickets. */
function betweenWickets(from: Spot, lane: number, plan: Plan, time: number, there: Doing): Place {
  const start = plan.contact + 0.12;
  const each = Math.min(0.62, (DEAD_BALL - start) / plan.runs);
  const done = Math.floor((time - start) / each);
  const [near, far] = [at(lane, from.z), at(lane, -from.z)];
  if (done >= plan.runs) {
    const end = plan.runs % 2 === 0 ? near : far;
    const looksAway = end.z > 0 && there.is !== 'raise';
    return { ...end, turn: looksAway ? AWAY : 0, doing: there };
  }
  const part = clamp((time - start) / each - done);
  const [a, b] = done % 2 === 0 ? [near, far] : [far, near];
  return run(done === 0 ? from : a, b, part, READY, 0);
}

function strikerAt(moment: Moment): Place {
  const { plan, time, next, isMilestone } = moment;
  const waits = plan === null || time >= DEAD_BALL;
  const pair = waits ? next : plan;
  const home = strikerPlace(pair);
  const turn = (-Math.PI / 2) * sideOf(pair);
  if (waits) return { ...home, turn, doing: { is: 'bat', stroke: 'block', part: -1 } };

  const { contact, stroke, settled } = plan;
  if (plan.out === 'striker' && time > settled + 0.12) {
    // Aside, so that everybody can see what happened to the stumps.
    const from = strikerAt({ ...moment, time: settled + 0.12 });
    const aside = at(from.x + 0.9 * sideOf(plan), from.z + 0.5);
    return run(from, aside, (time - settled - 0.12) / 0.3, SAD, 0);
  }
  if (isMilestone && time > settled + 0.25 && plan.runs === 0)
    return { ...home, turn: 0, doing: { is: 'raise' } };
  if (plan.runs > 0 && time > contact + 0.12) {
    const there: Doing = isMilestone ? { is: 'raise' } : STAND;
    return betweenWickets(home, 1.7 * armOf(plan), plan, time, there);
  }
  // Lifts the bat as the ball leaves the hand, and then swings.
  const lift = clamp((time - 0.02) / (contact - 0.2));
  const swing = clamp((time - contact + 0.13) / 0.36);
  return { ...home, turn, doing: { is: 'bat', stroke, part: swing > 0 ? swing : lift - 1 } };
}

function nonStrikerAt({ plan, time, next }: Moment): Place {
  const waits = plan === null || time >= DEAD_BALL;
  const home = nonStrikerPlace(waits ? next : plan);
  if (!waits && plan.runs > 0 && time > plan.contact + 0.12)
    return betweenWickets(home, home.x, plan, time, plan.out === 'nonStriker' ? SAD : STAND);
  return { ...home, turn: AWAY, doing: STAND };
}

/** The batters have changed ends, so each of them now stands where the other one did. */
const haveCrossed = ({ plan, time }: Moment) =>
  plan !== null && time >= DEAD_BALL && plan.runs % 2 === 1;

/**
 * Both batters. Somebody who is out walks off to the left, and the next one comes in from there,
 * before the next ball is bowled.
 */
function batters(moment: Moment): { striker: Place[]; nonStriker: Place[] } {
  const { plan, time, before } = moment;
  const roles = { striker: strikerAt, nonStriker: nonStrikerAt };
  const swapped = { striker: nonStrikerAt, nonStriker: strikerAt };

  const placesOf = (who: 'striker' | 'nonStriker'): Place[] => {
    const role = roles[who];
    if (!plan) return [role(moment)];
    // After an odd number of runs nobody has to run back. They only change jobs.
    const after = plan.runs % 2 === 1 ? swapped[who] : role;
    const leaves = plan.out === who ? Math.max(plan.settled + 0.5, 1.35) : DEAD_BALL;
    if (time < leaves) {
      const place = role(moment);
      if (!before || time >= HURRY) return [place];
      const { striker, nonStriker } = batters(before);
      const from = nearest(place, [...striker, ...nonStriker]);
      return [run(from, place, time / HURRY, place.doing, place.turn)];
    }
    const from = role({ ...moment, time: leaves - 0.001 });
    const home = after({ ...moment, time: DEAD_BALL });
    if (plan.out !== who)
      return [run(from, home, (time - leaves) / GO_BACK, home.doing, home.turn)];
    const goes = clamp((time - leaves) / (2.9 - leaves));
    const comes = clamp(time - 1.9);
    return [
      { ...run(from, at(-17, from.z + 3), goes, STAND, 0), size: clamp((1 - goes) * 7) },
      { ...run(at(-15, home.z - 2), home, comes, home.doing, home.turn), size: clamp(comes * 7) },
    ].filter(({ size }) => size > 0);
  };
  return { striker: placesOf('striker'), nonStriker: placesOf('nonStriker') };
}

function fielder(index: number, { plan, time, next }: Moment): Place {
  const waits = plan === null || time >= DEAD_BALL;
  const home = fieldFor(waits ? next.leftHanded : plan.leftHanded)[index]!;
  const batter = at(0, -STUMPS);
  const watching = { ...home, turn: towards(home, batter) };
  if (waits) return { ...watching, doing: READY };

  const { fielder: chaser, contact, settled } = plan;
  if (chaser?.index === index) {
    const { to } = chaser;
    const isCatch = plan.out !== null && plan.stumps === null;
    // The hands go up before a catch comes down.
    const arrives = chaser.at - (isCatch ? 0.22 : 0.02);
    const there: Doing =
      plan.out && time > settled
        ? CHEER
        : isCatch
          ? { is: 'catch', height: 1.5 }
          : plan.isBoundary
            ? SAD
            : STAND;
    const part = (time - contact - 0.08) / (arrives - contact - 0.08);
    return run(home, to, part, there, towards(to, batter));
  }
  if (plan.out && time > settled && index < 4) {
    // The ones close by come running to celebrate.
    const middle = at(home.x * 0.16, -3 + home.z * 0.1);
    return run(home, middle, (time - settled) / 1.1, CHEER, towards(middle, batter));
  }
  const ball = ballAt(plan.path, time);
  return { ...watching, turn: towards(home, time > contact ? ball : batter), doing: READY };
}

export interface Cast {
  figures: Figure[];
  striker: Figure;
  /** Whoever has the ball in the hand. Null while it is on its way. */
  holder: Figure | null;
}

/** Puts everybody in their place for one moment of the match. */
export function cast(moment: Moment, kits: Kits): Cast {
  const { plan, time, next } = moment;
  const waits = plan === null || time >= DEAD_BALL;
  const pair = waits ? next : plan;
  const figure = (place: Place, kit: Kit, mirrored = false): Figure => ({
    ...place,
    kit,
    mirrored,
    size: moment.size * (place.size ?? 1),
  });

  const theBowler = figure(bowler(moment), kits.fielder, pair.leftArm);
  const theKeeper = figure(settle(keeper, moment), kits.keeper);
  const { striker, nonStriker } = batters(moment);
  const isSwapped = haveCrossed(moment);
  const strikers = striker.map((place) =>
    figure(place, kits.batter, pair.leftHanded && !isSwapped),
  );
  const others = nonStriker.map((place) =>
    figure(place, kits.batter, pair.leftHanded && isSwapped),
  );
  const field = fieldFor(false).map((_, i) =>
    figure(
      settle((m) => fielder(i, m), moment),
      kits.fielder,
    ),
  );
  const holders = {
    bowler: theBowler,
    keeper: theKeeper,
    fielder: field[plan?.fielder?.index ?? 0]!,
  };
  const isOnItsWay = !waits && time >= RELEASE && time < plan.path.at(-1)!.end;
  const holder = waits || time < RELEASE ? 'bowler' : isOnItsWay ? null : plan.holder;
  return {
    figures: [
      theBowler,
      ...strikers,
      ...others,
      theKeeper,
      figure(settle(umpire, moment), kits.umpire),
      figure({ x: 25, z: -9.5, turn: -Math.PI / 2, doing: STAND }, kits.umpire),
      ...field,
    ],
    striker: strikers[0]!,
    holder: holder && holders[holder],
  };
}
