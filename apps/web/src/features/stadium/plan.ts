import { playerInfo, type Ball } from '@krikbuzz/shared';
import { DIRECTIONS, scatter } from '@/features/scoreboard/regions';

/*
 * Works out what one ball looks like: where it flies, who fields it, when the stumps fall. There is
 * nothing to draw in here, so all of it can be tested.
 *
 * Lengths are in metres and times in seconds from the moment the ball arrives from the server. The
 * middle of the pitch is the middle of the world. The batter is at the far end (z < 0) and the
 * camera at the near one, which puts the off side of a right-hander on the left (x < 0).
 */

export interface Point {
  x: number;
  y: number;
  z: number;
}

/** One stretch of the ball's way. */
export interface Leg {
  from: Point;
  to: Point;
  start: number;
  end: number;
  /** How far it rises above the straight line. */
  arc: number;
  /** Slows down, as a ball does that rolls through grass. */
  rolls: boolean;
}

export type Stroke =
  'drive' | 'loft' | 'pull' | 'cut' | 'flick' | 'sweep' | 'block' | 'miss' | 'leave' | 'duck';

export type Signal = 'none' | 'out' | 'four' | 'six' | 'wide' | 'noball' | 'bye';

/** `follow` turns with the ball. `behind` looks out from behind the batter, for straight shots. */
export type Shot = 'wide' | 'follow' | 'behind' | 'stumps' | 'umpire';

export interface Plan {
  path: Leg[];
  style: 'pace' | 'spin';
  /** When the ball gets to the batter. */
  contact: number;
  stroke: Stroke;
  leftHanded: boolean;
  leftArm: boolean;
  /** The stumps that fall, if any do. */
  stumps: { at: number; end: 'batter' | 'bowler' } | null;
  /** The fielder who goes after the ball, by position, and where and when they meet it. */
  fielder: { index: number; to: Point; at: number } | null;
  /** Who has the ball in the end. Null when it lies somewhere. */
  holder: 'bowler' | 'keeper' | 'fielder' | null;
  /** How often the batters cross. */
  runs: number;
  /** Who has to go, if anybody. */
  out: 'striker' | 'nonStriker' | null;
  isBoundary: boolean;
  /** The score has to wait until now, or it would tell how the ball ends. */
  decided: number;
  /** The catch is taken, the rope is crossed: now the crowd knows too. */
  settled: number;
  signal: Signal;
  shot: Shot;
}

/** Both sets of stumps are this far from the middle. */
export const STUMPS = 10.06;
export const ROPE = 65;
/** Where the first row of the crowd begins. */
export const STANDS = 72;

export const RELEASE = 0.08;
/** After this many seconds everybody goes back to their places. */
export const DEAD_BALL = 2.15;
/** The score has to be there within a second, and the way through the network takes time as well. */
export const LONGEST_WAIT = 0.8;

const IN_THE_AIR = { pace: 0.38, spin: 0.46 };
/** The bat meets the ball a little in front of the stumps. */
const BAT_Z = -8.4;
export const KEEPER_Z = { pace: -19, spin: -11.8 };

/** Where the ball bounces, and how high it is when it gets to the batter. */
const LENGTHS: Record<string, { bounce: number; height: number }> = {
  Yorker: { bounce: -7.9, height: 0.16 },
  Full: { bounce: -5.2, height: 0.5 },
  'Good length': { bounce: -2.6, height: 0.8 },
  'Short of a length': { bounce: 0.2, height: 1.1 },
  Short: { bounce: 2.8, height: 1.6 },
};

/** How far from the middle stump, for a right-hander. */
const LINES: Record<string, number> = {
  'on the stumps': 0,
  'outside off': -0.42,
  'well outside off': -0.8,
  'wide of off stump': -1.5,
  'on the pads': 0.26,
  'on the body': 0.34,
};

const STROKES: Record<string, Stroke> = {
  driven: 'drive',
  pushed: 'drive',
  lofted: 'loft',
  pulled: 'pull',
  cut: 'cut',
  edged: 'cut',
  flicked: 'flick',
  worked: 'flick',
  swept: 'sweep',
  defended: 'block',
  missed: 'miss',
  'swung at and missed': 'miss',
  'left alone': 'leave',
  'ducked under': 'duck',
};

/**
 * The nine who are neither bowling nor keeping: direction and distance from the batter. Left and
 * right look the same, so nobody has to change sides when a left-hander comes on strike. Only the
 * last one does, and that happens behind the camera.
 */
export const FIELD: readonly [degrees: number, metres: number][] = [
  [60, 31],
  [300, 31],
  [24, 34],
  [336, 34],
  [92, 57],
  [268, 57],
  [152, 52],
  [208, 52],
  [340, 66],
];

const point = (x: number, y: number, z: number): Point => ({ x, y, z });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** A spot on the grass, seen from the batter. Left-handers get a mirrored field. */
export function spot(degrees: number, metres: number, leftHanded: boolean, y = 0): Point {
  const angle = (degrees * Math.PI) / 180;
  const side = leftHanded ? 1 : -1;
  return point(side * Math.sin(angle) * metres, y, Math.cos(angle) * metres - STUMPS);
}

const [RIGHT, LEFT] = [false, true].map((leftHanded) =>
  FIELD.map(([degrees, metres], i) => spot(degrees, metres, leftHanded && i === FIELD.length - 1)),
);

export const fieldFor = (leftHanded: boolean): Point[] => (leftHanded ? LEFT! : RIGHT!);

/** The rope is around the middle of the pitch, so it is further away on one side of the batter. */
export function toTheRope(degrees: number, leftHanded: boolean, beyond = 0): Point {
  const { x, z } = spot(degrees, 1, leftHanded);
  const [dx, dz] = [x, z + STUMPS];
  const radius = ROPE + beyond;
  const along = STUMPS * dz + Math.sqrt((STUMPS * dz) ** 2 - STUMPS ** 2 + radius ** 2);
  return point(dx * along, 0, dz * along - STUMPS);
}

/** The same as a spot, but never closer to the rope than a fielder can stop a ball. */
function inPlay(degrees: number, metres: number, leftHanded: boolean, y: number): Point {
  const place = spot(degrees, metres, leftHanded, y);
  if (Math.hypot(place.x, place.z) < ROPE - 3) return place;
  return { ...toTheRope(degrees, leftHanded, -3), y };
}

function nearest(to: Point, field: Point[]): number {
  let best = 0;
  for (const [i, place] of field.entries()) {
    if (distance(place, to) < distance(field[best]!, to)) best = i;
  }
  return best;
}

/** Builds the way of the ball piece by piece, each one starting where the last one ended. */
class Way {
  readonly legs: Leg[] = [];

  constructor(
    private at: Point,
    private time: number,
  ) {}

  go(to: Point, seconds: number, { arc = 0, rolls = false } = {}): this {
    const end = this.time + seconds;
    this.legs.push({ from: this.at, to, start: this.time, end, arc, rolls });
    this.at = to;
    this.time = end;
    return this;
  }

  get now(): number {
    return this.time;
  }
}

/** How far a ball along the ground gets, and how long that takes. */
const GROUND: Record<number, { metres: number; seconds: number }> = {
  0: { metres: 24, seconds: 0.55 },
  1: { metres: 37, seconds: 0.85 },
  2: { metres: 48, seconds: 1 },
  3: { metres: 57, seconds: 1.1 },
};

/** Fielders in the deep stand near the rope, the others save one run. */
const isDeep = (region: string) => /deep|long|third|fine/.test(region);

export function planFor(ball: Ball): Plan {
  const { detail, wicket, batRuns, extras, extraType } = ball;
  const { leftHanded } = playerInfo(ball.batter);
  const { leftArm, bowls } = playerInfo(ball.bowler);
  // For a stumping the keeper has to stand up to the stumps, whoever is bowling.
  const style = wicket?.kind === 'stumped' ? 'spin' : (bowls ?? 'pace');
  const side = leftHanded ? -1 : 1;
  const arm = leftArm ? 1 : -1;

  const length = LENGTHS[detail.length] ?? LENGTHS['Good length']!;
  const line = (LINES[detail.line] ?? 0) * side;
  const contact = RELEASE + IN_THE_AIR[style];
  const keeper = point(line * 0.7, 0.8, KEEPER_Z[style]);

  const hand = point(0.38 * arm, 2.6, STUMPS - 1.2);
  const untilBounce = (hand.z - length.bounce) / (hand.z - BAT_Z);
  const bounce = point(line * untilBounce + hand.x * (1 - untilBounce), 0.12, length.bounce);
  const way = new Way(hand, RELEASE)
    .go(bounce, IN_THE_AIR[style] * untilBounce, { arc: style === 'spin' ? 1.1 : 0.35 })
    .go(point(line, length.height, BAT_Z), IN_THE_AIR[style] * (1 - untilBounce), { arc: 0.05 });

  const plan: Plan = {
    path: way.legs,
    style,
    contact,
    stroke: STROKES[detail.shot] ?? 'block',
    leftHanded,
    leftArm,
    stumps: null,
    fielder: null,
    holder: null,
    runs: 0,
    out: wicket && (wicket.player === ball.batter ? 'striker' : 'nonStriker'),
    isBoundary: false,
    decided: 0,
    settled: contact + 0.1,
    signal: signalFor(ball),
    shot: 'wide',
  };
  const field = fieldFor(leftHanded);
  const direction = DIRECTIONS[detail.region];
  const degrees = (direction ?? 170) + scatter(ball.seq);

  /** Sends the nearest fielder to where the ball ends up. */
  const chase = (to: Point, at: number) => {
    plan.fielder = { index: nearest(to, field), to: { ...to, y: 0 }, at };
  };
  /** A ball that comes towards the camera can only be watched from the other end. */
  const watch = (to: Point) => {
    const isStraight = Math.abs(to.x) < 0.65 * (to.z + STUMPS);
    plan.shot = isStraight ? 'behind' : 'follow';
  };
  const ballFlies = () => {
    if (wicket?.kind === 'caught') playCatch();
    else if (wicket) playWicket(wicket.kind);
    else if (extraType === null || extraType === 'noball') playShot(batRuns);
    else playMiss(extraType === 'wide' ? extras - 1 : extras);
  };

  function playWicket(kind: string): void {
    plan.shot = 'stumps';
    if (kind === 'bowled') {
      way
        .go(point(line * 0.2, Math.min(0.6, length.height), -STUMPS), 0.05)
        .go(point(0.9 * side, 0.12, -13.5), 0.4, { arc: 0.5, rolls: true });
      plan.stumps = { at: contact + 0.05, end: 'batter' };
      plan.settled = contact + 0.08;
    } else if (kind === 'lbw') {
      way
        .go(point(line * 0.3, 0.45, -9), 0.03)
        .go(point(0.7 * side, 0.12, -7.4), 0.35, { arc: 0.2, rolls: true });
      plan.settled = contact + 0.45;
      plan.shot = 'umpire';
    } else if (kind === 'run out') {
      const stop = spot(degrees, GROUND[0]!.metres, leftHanded, 0.12);
      const end = plan.out === 'striker' ? 'bowler' : 'batter';
      way
        .go(stop, 0.42, { rolls: true })
        .go(point(0, 0.6, end === 'bowler' ? STUMPS : -STUMPS), 0.32, { arc: 1 });
      chase(stop, way.now - 0.32);
      plan.stumps = { at: way.now, end };
      plan.settled = way.now + 0.03;
      way.go(point(1.3, 0.12, end === 'bowler' ? STUMPS + 1.6 : -STUMPS - 1.6), 0.4, {
        rolls: true,
      });
      plan.runs = batRuns + 1;
      plan.shot = 'wide';
    } else {
      // Stumped, or the batter has kicked the stumps over.
      toTheKeeper();
      plan.stumps = { at: contact + 0.24, end: 'batter' };
      plan.settled = contact + 0.27;
    }
  }

  function playCatch(): void {
    if (direction === undefined) {
      // An edge to the keeper, or a ball that is hit straight back to the bowler.
      const back = detail.region === 'the bowler';
      way.go(back ? point(0.4 * arm, 1.5, 6.4) : { ...keeper, y: 1.1 }, back ? 0.3 : 0.24);
      plan.holder = back ? 'bowler' : 'keeper';
    } else {
      const near = inPlay(degrees, 30, leftHanded, 1.9);
      // Where nobody is close by, somebody has to run in from the deep.
      const deep = isDeep(detail.region) || distance(field[nearest(near, field)]!, near) > 15;
      const hands = deep ? inPlay(degrees, 50, leftHanded, 1.9) : near;
      way.go(hands, deep ? 0.95 : 0.6, { arc: deep ? 13 : 3.5 });
      chase(hands, way.now);
      plan.holder = 'fielder';
      watch(hands);
    }
    plan.settled = way.now + 0.04;
  }

  function playShot(runs: number): void {
    if (direction === undefined || plan.stroke === 'block') {
      if (plan.stroke === 'block') {
        way.go(point(-1.6 * side, 0.12, -4.4), 0.5, { rolls: true });
        plan.runs = runs;
      } else playMiss(runs);
      return;
    }
    if (runs === 6) {
      const crowd = toTheRope(degrees, leftHanded, 14);
      way.go({ ...crowd, y: 6.5 }, 1.25, { arc: 15 });
      plan.isBoundary = true;
      plan.settled = contact + 1.02;
      watch(crowd);
    } else if (runs >= 4) {
      const boards = toTheRope(degrees, leftHanded, 2.6);
      if (plan.stroke === 'loft') {
        way
          .go(spot(degrees, 44, leftHanded, 0.12), 0.7, { arc: 7 })
          .go({ ...boards, y: 0.4 }, 0.35, { arc: 0.6 });
      } else way.go({ ...boards, y: 0.12 }, 1.02, { rolls: true });
      plan.isBoundary = true;
      plan.settled = way.now - 0.06;
      chase(toTheRope(degrees, leftHanded, -5), way.now + 0.1);
      watch(boards);
    } else runAfter(runs);
  }

  function toTheKeeper(): void {
    way.go(keeper, style === 'spin' ? 0.12 : 0.26);
    plan.holder = 'keeper';
  }

  /** Nobody hit it, so it goes to the keeper, or past them if the batters ran. */
  function playMiss(ran: number): void {
    if (ran === 0) toTheKeeper();
    else if (ran >= 4) {
      way.go({ ...toTheRope(degrees, leftHanded, 2.6), y: 0.12 }, 1.02, { rolls: true });
      plan.isBoundary = true;
      plan.settled = way.now - 0.06;
      chase(toTheRope(degrees, leftHanded, -5), way.now + 0.1);
      plan.shot = 'follow';
    } else runAfter(ran);
  }

  function runAfter(runs: number): void {
    const { metres, seconds } = GROUND[runs] ?? GROUND[1]!;
    const stop = inPlay(degrees, metres, leftHanded, 0.12);
    way.go(stop, seconds, { rolls: true });
    chase(stop, way.now);
    // A run or two is not worth a cut to the other end.
    if (runs > 0) watch(stop);
    if (plan.shot === 'behind') plan.shot = 'wide';
    // Back to the keeper if the batters are running, and otherwise to the bowler.
    way
      .go({ ...stop, y: 1.6 }, 0.12)
      .go(runs > 0 ? point(0, 1, -STUMPS - 0.9) : point(0.4 * arm, 1.4, 6.2), 0.45, { arc: 2.5 });
    plan.holder = runs > 0 ? 'keeper' : 'bowler';
    plan.runs = runs;
    plan.settled = contact + (runs > 0 ? 0.3 : 0.1);
  }

  ballFlies();
  plan.decided = Math.min(LONGEST_WAIT, plan.settled);
  return plan;
}

function signalFor({ wicket, batRuns, extraType }: Ball): Signal {
  if (wicket) return wicket.kind === 'bowled' || wicket.kind === 'caught' ? 'none' : 'out';
  if (extraType === 'noball') return 'noball';
  if (batRuns === 6) return 'six';
  if (batRuns === 4) return 'four';
  if (extraType === 'wide') return 'wide';
  return extraType ? 'bye' : 'none';
}

/** Where the ball is at a given moment. Before the release it is still in the bowler's hand. */
export function ballAt(path: Leg[], time: number): Point {
  const leg = path.find((l) => time < l.end) ?? path.at(-1)!;
  const part = Math.min(1, Math.max(0, (time - leg.start) / (leg.end - leg.start)));
  const along = leg.rolls ? 1 - (1 - part) ** 1.7 : part;
  const { from, to } = leg;
  return point(
    from.x + (to.x - from.x) * along,
    from.y + (to.y - from.y) * along + leg.arc * 4 * part * (1 - part),
    from.z + (to.z - from.z) * along,
  );
}
