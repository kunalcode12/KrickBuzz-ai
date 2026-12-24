import type { Capsules, Tint } from './capsules';
import type { Point, Signal, Stroke } from './plan';

/*
 * Stick figures. A pose says where the hands, the feet and the head are. The arms and legs in
 * between follow from that.
 *
 * Seen from the figure itself: x is to its left, y is up and z is to the front.
 */

type Spot = readonly [x: number, y: number, z: number];

interface Pose {
  /** Height of the hips. */
  hips: number;
  /** How far the shoulders are in front of the hips. */
  lean: number;
  leftFoot: Spot;
  rightFoot: Spot;
  leftHand: Spot;
  rightHand: Spot;
  /** Off the ground. */
  jump?: number;
  /** The end of the bat. The other end is in the left hand. */
  bat?: Spot;
  /** The umpire's raised finger. */
  finger?: Spot;
}

export type Doing =
  | { is: 'stand' | 'ready' | 'squat' | 'cheer' | 'sad' | 'raise' }
  | { is: 'run'; stride: number }
  /** `part` goes from 0 to 1, and halfway the ball leaves the hand. */
  | { is: 'bowl'; part: number }
  /** From -1, with the bat on the ground, over 0, where it is lifted, to 1. It hits at a half. */
  | { is: 'bat'; stroke: Stroke; part: number }
  | { is: 'signal'; signal: Signal }
  | { is: 'catch'; height: number };

export interface Kit {
  shirt: Tint;
  trousers: Tint;
  cap: Tint;
  /** Wide and light, for the batters and the keeper. */
  pads?: Tint;
  gloves?: Tint;
  hasBat?: boolean;
}

export interface Figure {
  x: number;
  z: number;
  /** In radians. 0 looks towards the camera. */
  turn: number;
  /** A left-hander is a right-hander in the mirror. */
  mirrored: boolean;
  /** How much bigger than usual. From high up nobody could tell the players apart otherwise. */
  size: number;
  doing: Doing;
  kit: Kit;
}

/** Everybody is taller than life, or nobody would recognise them on a phone. */
export const SCALE = 1.28;

const SKIN: Tint = [0.74, 0.5, 0.35];
const WHITE: Tint = [0.97, 0.97, 0.94];
const INK: Tint = [0.09, 0.094, 0.1];
const WOOD: Tint = [0.96, 0.8, 0.52];

const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const between = (a: Spot, b: Spot, part: number): Spot => [
  mix(a[0], b[0], part),
  mix(a[1], b[1], part),
  mix(a[2], b[2], part),
];

/** Hands and the end of the bat: lifted, meeting the ball, and following through. */
type Swing = readonly [Spot, Spot, Spot, Spot, Spot, Spot];

const LIFTED: readonly [Spot, Spot] = [
  [-0.26, 1.2, 0.2],
  [-0.72, 1.85, 0.05],
];
const GUARD: readonly [Spot, Spot] = [
  [0.02, 0.92, 0.32],
  [-0.12, 0.12, 0.42],
];

const SWINGS: Record<Stroke, Swing> = {
  drive: [...LIFTED, [0.14, 0.95, 0.34], [0.06, 0.2, 0.52], [0.36, 1.55, 0.26], [0.1, 2.2, -0.12]],
  loft: [...LIFTED, [0.14, 0.98, 0.36], [0.26, 0.3, 0.62], [0.3, 1.9, 0.06], [-0.34, 2.2, -0.42]],
  pull: [...LIFTED, [0.14, 1.2, 0.45], [0.34, 1.28, 1.2], [0.32, 1.5, -0.1], [0, 1.75, -0.8]],
  cut: [...LIFTED, [-0.05, 1.15, 0.5], [-0.12, 1, 1.25], [0.36, 1.45, 0.3], [0.85, 1.85, 0.1]],
  flick: [...LIFTED, [0.14, 0.95, 0.36], [0.24, 0.3, 0.6], [0.32, 1.4, 0.08], [0.45, 1.85, -0.5]],
  sweep: [...LIFTED, [0.16, 0.6, 0.45], [0.4, 0.25, 1.1], [0.3, 0.9, 0.08], [0.1, 1, -0.65]],
  block: [...LIFTED, [0.24, 0.98, 0.34], [0.1, 0.22, 0.38], [0.26, 0.98, 0.34], [0.12, 0.22, 0.38]],
  miss: [...LIFTED, [0.14, 0.95, 0.34], [0.06, 0.2, 0.52], [0.36, 1.4, 0.24], [0.42, 2.05, -0.02]],
  leave: [...LIFTED, [-0.12, 1.6, 0.12], [-0.36, 2.3, 0.1], [-0.12, 1.6, 0.12], [-0.36, 2.3, 0.1]],
  duck: [...LIFTED, [-0.1, 0.75, 0.3], [-0.4, 1.2, 0.25], [-0.1, 0.75, 0.3], [-0.4, 1.2, 0.25]],
};

const STAND: Pose = {
  hips: 0.94,
  lean: 0,
  leftFoot: [0.16, 0, 0],
  rightFoot: [-0.16, 0, 0],
  leftHand: [0.34, 0.86, 0.06],
  rightHand: [-0.34, 0.86, 0.06],
};

function signalPose(signal: Signal, clock: number): Pose {
  const wave = Math.sin(clock * 9);
  switch (signal) {
    case 'out':
      return { ...STAND, rightHand: [-0.42, 2, 0.12], finger: [-0.42, 2.3, 0.14] };
    case 'six':
      return { ...STAND, leftHand: [0.32, 2.35, 0], rightHand: [-0.32, 2.35, 0] };
    case 'four':
      return { ...STAND, rightHand: [-0.2 + wave * 0.55, 1.4, 0.55] };
    case 'wide':
      return { ...STAND, leftHand: [1, 1.52, 0], rightHand: [-1, 1.52, 0] };
    case 'noball':
      return { ...STAND, rightHand: [-1, 1.52, 0] };
    case 'bye':
      return { ...STAND, rightHand: [-0.22 + wave * 0.08, 2.3, 0.1] };
    case 'none':
      return STAND;
  }
}

function batPose(stroke: Stroke, part: number, clock: number): Pose {
  const [h0, b0, h1, b1, h2, b2] = SWINGS[stroke];
  const swung = Math.min(1, Math.max(0, part * 2));
  const low = stroke === 'sweep' ? 0.56 : stroke === 'duck' ? 0.5 : 0.84;
  let [hands, bat]: readonly [Spot, Spot] = [between(h0, h1, swung), between(b0, b1, swung)];
  if (part > 0.5) [hands, bat] = [between(h1, h2, part * 2 - 1), between(b1, b2, part * 2 - 1)];
  if (part < 0) {
    // Waiting for the bowler, tapping the ground.
    const tap = Math.max(0, Math.sin(clock * 5)) * 0.1 * -part;
    const [h, b] = GUARD;
    hands = between(h0, h, -part);
    bat = between(b0, [b[0], b[1] + tap, b[2]], -part);
  }
  return {
    hips: mix(0.84, low, swung),
    lean: stroke === 'duck' ? mix(0.16, 0.42, swung) : 0.16,
    leftFoot: [mix(0.26, stroke === 'leave' ? 0.26 : 0.52, swung), 0, 0.04],
    rightFoot: [-0.3, 0, 0],
    leftHand: hands,
    rightHand: [hands[0] - 0.05, hands[1] - 0.1, hands[2] + 0.02],
    bat,
  };
}

function runPose(stride: number, hasBat: boolean): Pose {
  const swing = Math.sin(stride);
  const lift = Math.cos(stride);
  const leftHand: Spot = [0.3, 1.12 + Math.max(0, -swing) * 0.2, 0.12 - swing * 0.42];
  return {
    hips: 0.92 + Math.abs(lift) * 0.05,
    lean: 0.22,
    leftFoot: [0.12, Math.max(0, lift) * 0.36, swing * 0.58],
    rightFoot: [-0.12, Math.max(0, -lift) * 0.36, -swing * 0.58],
    leftHand,
    rightHand: [-0.3, 1.12 + Math.max(0, swing) * 0.2, 0.12 + swing * 0.42],
    ...(hasBat && { bat: [leftHand[0] + 0.12, leftHand[1] - 0.25, leftHand[2] + 0.75] }),
  };
}

function poseOf({ doing, kit }: Figure, clock: number, seed: number): Pose {
  switch (doing.is) {
    case 'stand': {
      const leftHand = STAND.leftHand;
      return kit.hasBat ? { ...STAND, bat: [leftHand[0] + 0.06, 0.05, 0.22] } : STAND;
    }
    case 'ready':
      return {
        hips: 0.76 + Math.sin(clock * 2.2 + seed) * 0.02,
        lean: 0.36,
        leftFoot: [0.28, 0, 0],
        rightFoot: [-0.28, 0, 0],
        leftHand: [0.22, 0.66, 0.42],
        rightHand: [-0.22, 0.66, 0.42],
      };
    case 'squat':
      return {
        hips: 0.46,
        lean: 0.24,
        leftFoot: [0.3, 0, 0],
        rightFoot: [-0.3, 0, 0],
        leftHand: [0.1, 0.5, 0.56],
        rightHand: [-0.1, 0.5, 0.56],
      };
    case 'cheer': {
      const beat = Math.sin(clock * 9 + seed);
      return {
        ...STAND,
        jump: Math.abs(beat) * 0.34,
        leftHand: [0.42, 2.05 + beat * 0.12, 0.1],
        rightHand: [-0.42, 2.05 - beat * 0.12, 0.1],
      };
    }
    case 'raise':
      return { ...STAND, leftHand: [0.36, 2, 0.12], bat: [0.62, 2.85, 0.12] };
    case 'sad':
      return {
        ...STAND,
        lean: 0.14,
        leftHand: [0.28, 1.04, 0.02],
        rightHand: [-0.28, 1.04, 0.02],
        ...(kit.hasBat && { bat: [0.42, 0.3, 0.2] as const }),
      };
    case 'run':
      return runPose(doing.stride, kit.hasBat ?? false);
    case 'bowl': {
      // The bowling arm comes over the top while the other one pulls down.
      const over = mix(-2.7, 2.7, doing.part);
      const other = mix(0.2, 2.8, doing.part);
      return {
        hips: 0.92,
        lean: mix(-0.12, 0.34, doing.part),
        leftFoot: [0.1, 0, 0.62],
        rightFoot: [-0.1, mix(0.1, 0.42, doing.part), -0.55],
        leftHand: [0.26, 1.46 + Math.cos(other) * 0.6, 0.1 + Math.sin(other) * 0.6],
        rightHand: [-0.26, 1.46 + Math.cos(over) * 0.68, 0.1 + Math.sin(over) * 0.68],
      };
    }
    case 'bat':
      return batPose(doing.stroke, doing.part, clock);
    case 'signal':
      return signalPose(doing.signal, clock);
    case 'catch':
      return {
        ...STAND,
        leftHand: [0.12, doing.height, 0.4],
        rightHand: [-0.12, doing.height, 0.4],
      };
  }
}

function place(figure: Figure, [x, y, z]: Spot, jump: number): Point {
  const side = figure.mirrored ? -x : x;
  const [cos, sin] = [Math.cos(figure.turn), Math.sin(figure.turn)];
  const scale = SCALE * figure.size;
  return {
    x: figure.x + (side * cos + z * sin) * scale,
    y: (y + jump) * scale,
    z: figure.z + (z * cos - side * sin) * scale,
  };
}

/** Bends an arm or a leg by moving its middle a little to the front or to the back. */
const bend = (a: Spot, b: Spot, by: number): Spot => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
  (a[2] + b[2]) / 2 + by,
];

/** Draws one figure and returns where its right hand is, for whoever has the ball. */
export function draw(to: Capsules, figure: Figure, clock: number, seed: number): Point {
  const { kit, doing } = figure;
  const pose = poseOf(figure, clock, seed);
  const scale = SCALE * figure.size;
  const at = (spot: Spot) => place(figure, spot, pose.jump ?? 0);
  const stick = (a: Spot, b: Spot, radius: number, colour: Tint, hasOutline = true) =>
    to.add(at(a), at(b), radius * scale, colour, hasOutline);

  const { hips, lean } = pose;
  const chest: Spot = [0, hips + 0.4, lean * 0.8];
  const head: Spot = [0, hips + 0.84, lean * 1.25];

  for (const [foot, side] of [
    [pose.leftFoot, 0.1],
    [pose.rightFoot, -0.1],
  ] as const) {
    const hip: Spot = [side, hips - 0.03, 0];
    const ankle: Spot = [foot[0], foot[1] + 0.09, foot[2]];
    const knee = bend(hip, ankle, 0.03 + (0.94 - hips) * 0.7);
    stick(hip, knee, 0.095, kit.trousers);
    stick(knee, ankle, kit.pads ? 0.125 : 0.08, kit.pads ?? kit.trousers);
    stick(ankle, [ankle[0], ankle[1] - 0.02, ankle[2] + 0.13], 0.075, WHITE);
  }

  stick([0, hips, 0], chest, 0.19, kit.shirt);
  for (const [hand, side] of [
    [pose.leftHand, 0.22],
    [pose.rightHand, -0.22],
  ] as const) {
    const shoulder: Spot = [side, hips + 0.46, lean];
    const elbow = bend(shoulder, hand, -0.09);
    stick(shoulder, elbow, 0.082, kit.shirt);
    stick(elbow, hand, 0.062, SKIN);
    if (kit.gloves) to.ball(at(hand), 0.115 * scale, kit.gloves);
  }

  // A batter stands sideways and looks at the bowler over the shoulder.
  const isSideOn = doing.is === 'bat';
  const ahead = (out: number, across: number, up: number): Spot =>
    isSideOn ? [out, head[1] + up, head[2] - across] : [across, head[1] + up, head[2] + out];
  to.ball(at(head), 0.235 * scale, SKIN);
  to.ball(at(ahead(-0.015, 0, 0.1)), 0.23 * scale, kit.cap);
  stick(ahead(0.1, 0, 0.12), ahead(0.3, 0, 0.09), 0.055, kit.cap, false);
  for (const across of [-0.085, 0.085])
    stick(ahead(0.215, across, -0.04), ahead(0.215, across, -0.01), 0.03, INK, false);

  if (pose.bat) {
    const shoulder = between(pose.leftHand, pose.bat, 0.38);
    stick(pose.leftHand, shoulder, 0.035, INK);
    stick(shoulder, pose.bat, 0.085, WOOD);
  }
  if (pose.finger) stick(pose.rightHand, pose.finger, 0.04, SKIN);
  return at(pose.rightHand);
}
