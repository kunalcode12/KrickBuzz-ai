import { PerspectiveCamera, Vector3 } from 'three';
import type { Figure } from './figure';
import { ROWS } from './ground';
import { DEAD_BALL, type Plan, type Point } from './plan';

/** Where a fan watches from: the television, a seat among the others, or a drone. */
export type Camera = 'tv' | 'stands' | 'above';

/** Where the camera stands, what it looks at, and how wide it sees. */
interface View {
  name: 'home' | 'ball' | 'stumps' | 'behind' | 'umpire' | 'hero' | 'seat' | 'above';
  from: Point;
  to: Point;
  /** From top to bottom, in degrees. */
  angle: number;
  /** How quickly it turns. Higher is quicker. */
  speed: number;
}

const at = (x: number, y: number, z: number): Point => ({ x, y, z });

/** Zooms in on something that gets further away, so that it stays about as big as it was. */
function zoom(from: Point, to: Point, metres: number, widest = 38): number {
  const distance = Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z);
  const angle = (2 * Math.atan(metres / 2 / distance) * 180) / Math.PI;
  return Math.min(widest, Math.max(15, angle));
}

/** High up behind the bowler, as on television. */
const HOME: View = {
  name: 'home',
  from: at(0, 8.5, 34),
  to: at(0, 0.6, -10),
  angle: 30,
  speed: 5,
};

/** Sees the whole ground at once and never moves. */
const ABOVE: View = {
  name: 'above',
  from: at(0, 74, 92),
  to: at(0, 0, 3),
  angle: 46,
  speed: 5,
};

/** In the fifth row, with the heads of the people in front just below the eyes. */
const [SEAT_RADIUS, SEAT_HEIGHT] = ROWS[4]!;
const SEAT_ANGLE = 0.5;
const SEAT: View = {
  name: 'seat',
  from: at(
    Math.sin(SEAT_ANGLE) * SEAT_RADIUS,
    SEAT_HEIGHT + 1.75,
    Math.cos(SEAT_ANGLE) * SEAT_RADIUS,
  ),
  to: at(4, -4, 6),
  angle: 40,
  speed: 3,
};

/** This much of the ground, in metres, has to fit next to the batter on a narrow phone. */
const WIDTH_AT_BATTER = 14.5;
const TO_BATTER = 44;

/** The ones that stand somewhere else. Going there or back is a cut and not a pan. */
const ELSEWHERE = new Set<View['name']>(['behind', 'umpire', 'hero', 'seat', 'above']);

export interface Scenery {
  plan: Plan | null;
  time: number;
  ball: Point;
  striker: Figure;
  isMilestone: boolean;
}

function onTelevision({ plan, time, ball, striker, isMilestone }: Scenery): View {
  if (!plan || time >= DEAD_BALL) return HOME;
  const { contact, settled, shot, leftHanded, leftArm } = plan;
  const side = leftHanded ? -1 : 1;

  if (isMilestone && time > settled + 0.3) {
    return {
      name: 'hero',
      from: at(striker.x - 1.6 * side, 1.4, striker.z + 9),
      to: at(striker.x, 2.3, striker.z),
      angle: 34,
      speed: 4,
    };
  }
  if (shot === 'umpire' && time > settled - 0.2) {
    const x = leftArm ? -1.1 : 1.1;
    return {
      name: 'umpire',
      from: at(x * -1.5, 2.6, 5),
      to: at(x, 2.3, 13),
      angle: 28,
      speed: 4,
    };
  }
  // Nobody wants to miss the moment when the bat hits the ball.
  if (time < contact + (shot === 'behind' ? 0.09 : 0.02))
    return { ...HOME, angle: HOME.angle - 2.5 * Math.min(1, time / contact) };
  switch (shot) {
    case 'follow': {
      const to = at(ball.x, ball.y * 0.8, ball.z);
      // A catch is worth a closer look.
      const metres = plan.out ? 20 : 27;
      return { ...HOME, name: 'ball', to, angle: zoom(HOME.from, to, metres), speed: 15 };
    }
    case 'behind': {
      const from = at(-1.9 * side, 3.1, -16);
      const to = at(ball.x * 0.94, 1.2 + ball.y * 0.75, Math.max(8, ball.z));
      return { name: 'behind', from, to, angle: zoom(from, to, 34), speed: 12 };
    }
    case 'stumps':
      return { ...HOME, name: 'stumps', to: at(-0.3 * side, 1.1, -10), angle: 13, speed: 9 };
    default:
      return { ...HOME, angle: 27.5 };
  }
}

/** Leans forward while the ball is in play, turns with it, and sits back to see everybody cheer. */
function fromTheStands({ plan, time, ball }: Scenery): View {
  if (!plan || time >= DEAD_BALL) return SEAT;
  const isBig = plan.isBoundary || plan.out;
  if (time > plan.settled + 0.25 && isBig)
    return { ...SEAT, to: at(ball.x * 0.35, -2, ball.z * 0.35), angle: 44, speed: 4 };
  const isHit = time > plan.contact;
  const to = isHit ? at(ball.x, ball.y * 0.7, ball.z) : at(0, 0.5, -3);
  return { ...SEAT, to, angle: zoom(SEAT.from, to, isHit ? 34 : 30), speed: isHit ? 8 : 5 };
}

/** Decides what the viewer sees, and moves the camera there. */
export class Director {
  readonly lens = new PerspectiveCamera(30, 1, 0.5, 420);
  camera: Camera = 'tv';
  private current: View = HOME;
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private angle = HOME.angle;
  /** Narrow screens need to see more from top to bottom to get the same width. */
  private stretch = 1;

  /** True while the whole ground is in the picture. */
  get isFarAway(): boolean {
    return this.current.name === 'above';
  }

  constructor(private readonly isStill: boolean) {
    this.jump();
  }

  /** `top` and `bottom` are covered by the score and the commentary, in pixels. */
  fit(width: number, height: number, top: number, bottom: number): void {
    const needed = 2 * Math.atan((WIDTH_AT_BATTER / 2 / TO_BATTER) * (height / width));
    this.stretch = Math.max(1, (needed * 180) / Math.PI / HOME.angle);
    this.lens.aspect = width / height;
    this.lens.setViewOffset(width, height, 0, (bottom - top) / 2, width, height);
  }

  move(scenery: Scenery, seconds: number, clock: number): void {
    const view = this.choose(scenery);
    const isCut =
      view.name !== this.current.name &&
      (ELSEWHERE.has(view.name) || ELSEWHERE.has(this.current.name));
    this.current = view;
    if (isCut) this.jump();

    const part = 1 - Math.exp(-view.speed * seconds);
    this.from.lerp(view.from, part);
    this.to.lerp(view.to, part);
    this.angle += (view.angle - this.angle) * part;

    const { lens } = this;
    lens.position.copy(this.from);
    // Nobody can hold a camera, or their head, perfectly still.
    if (!this.isStill && view.name !== 'above') lens.position.x += Math.sin(clock * 0.35) * 0.3;
    lens.lookAt(this.to);
    lens.fov = Math.min(74, this.angle * this.stretch);
    lens.updateProjectionMatrix();
  }

  /** Somebody who gets dizzy keeps a picture that doesn't move, whatever they choose. */
  private choose(scenery: Scenery): View {
    if (this.camera === 'above') return ABOVE;
    if (this.camera === 'stands') return this.isStill ? SEAT : fromTheStands(scenery);
    return this.isStill ? ABOVE : onTelevision(scenery);
  }

  private jump(): void {
    const { from, to, angle } = this.current;
    this.from.set(from.x, from.y, from.z);
    this.to.set(to.x, to.y, to.z);
    this.angle = angle;
  }
}
