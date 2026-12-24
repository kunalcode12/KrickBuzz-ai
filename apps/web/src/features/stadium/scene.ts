import {
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  Fog,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Scene as World,
  WebGLRenderer,
} from 'three';
import type { Ball } from '@krikbuzz/shared';
import { Capsules, type Tint } from './capsules';
import { Crowd } from './crowd';
import { Director, type Camera } from './director';
import { draw, SCALE } from './figure';
import { Ground, type ScreenText } from './ground';
import type { Look } from './look';
import { ballAt, DEAD_BALL, planFor, RELEASE, ROPE, STUMPS, type Plan, type Point } from './plan';
import { cast, kitsFor, type Kits, type Moment, type Pair } from './players';
import { Timing } from './timing';

const INK: Tint = [0.09, 0.094, 0.1];
const WHITE: Tint = [1, 1, 1];
const BUTTER: Tint = [1, 0.82, 0.41];
const CORAL: Tint = [1, 0.435, 0.357];

const MOST_CAPSULES = 520;
const MOST_SHADOWS = 24;
const LEAST_SHARP = 0.8;
const CONFETTI = 64;
/** A screen that asks for more than about 100 pictures a second gets every other one. */
const SHORTEST_FRAME_MS = 9.5;

export interface SceneOptions {
  look: Look;
  /** The font of the words on the boards. */
  font: string;
  /** Somebody asked their device for less motion. */
  isStill: boolean;
  isSmall: boolean;
}

export interface Sides {
  home: Tint;
  away: Tint;
  /** Which of the two is batting. */
  batting: 0 | 1;
}

interface Burst {
  at: Point;
  colours: Tint[];
  age: number;
}

/** Draws the match. It is told what happens and never asks for anything itself. */
export class Scene {
  private readonly renderer: WebGLRenderer;
  private readonly world = new World();
  private readonly ground: Ground;
  private readonly crowd: Crowd;
  private readonly director: Director;
  private readonly capsules = new Capsules(MOST_CAPSULES, INK);
  private readonly shadows: InstancedMesh;
  private readonly matrix = new Matrix4();

  private kits: Kits = kitsFor(CORAL, BUTTER);
  private next: Pair = { leftHanded: false, leftArm: false, style: 'pace' };
  /** How things stood when the last ball came in. */
  private before: Moment | null = null;
  private plan: Plan | null = null;
  private isMilestone = false;
  private readonly timing = new Timing();
  private burst: Burst | null = null;

  private clock = 0;
  private lastFrame = 0;
  private frame = 0;
  private slowFrames = 0;
  private sharpness: number;
  private size = { width: 1, height: 1, top: 0, bottom: 0 };

  constructor(
    canvas: HTMLCanvasElement,
    private readonly options: SceneOptions,
  ) {
    const { look, font, isStill, isSmall } = options;
    // Asked for here and not by three.js, which would also complain about it in the console.
    const context = canvas.getContext('webgl2', {
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!context) throw new Error('This browser has no 3D graphics');
    this.renderer = new WebGLRenderer({ canvas, context });
    this.renderer.setClearColor(0, 0);
    this.sharpness = Math.min(devicePixelRatio, isSmall ? 1.75 : 1.5);
    this.ground = new Ground(look, font, isSmall);
    this.crowd = new Crowd(look, isSmall);
    this.director = new Director(isStill);
    this.shadows = new InstancedMesh(
      new CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        color: '#0b1a12',
        transparent: true,
        opacity: look.shadow,
        depthWrite: false,
      }),
      MOST_SHADOWS,
    );
    this.shadows.instanceMatrix.setUsage(DynamicDrawUsage);
    this.shadows.frustumCulled = false;
    this.world.fog = new Fog(new Color(look.haze), 130, 330);
    this.world.add(this.ground.object, this.shadows, this.capsules.object, this.crowd.mesh);
  }

  setSides({ home, away, batting }: Sides): void {
    this.crowd.setColours(home, away);
    this.kits = batting === 0 ? kitsFor(home, away) : kitsFor(away, home);
  }

  /** Who bowls to whom once the ball that is being played is over. */
  setNext(pair: Pair): void {
    this.next = pair;
  }

  setCamera(camera: Camera): void {
    this.director.camera = camera;
  }

  setScreen(text: ScreenText): void {
    this.ground.screen.show(text);
  }

  setBoards(words: string[], background: string, ink = '#17181a'): void {
    this.ground.boards.show(words, background, ink);
    this.ground.ring.show(words, background, ink);
  }

  resize(width: number, height: number, top: number, bottom: number): void {
    this.size = { width, height, top, bottom };
    this.renderer.setPixelRatio(this.sharpness);
    this.renderer.setSize(width, height, false);
    this.director.fit(width, height, top, bottom);
    this.drawFrame(0);
  }

  /** A milestone is a batter's fifty or hundred. */
  bowl(ball: Ball, isMilestone: boolean): Plan {
    this.before = { ...this.moment, before: null };
    this.timing.start();
    this.plan = planFor(ball);
    this.isMilestone = isMilestone;
    return this.plan;
  }

  /** The bowler has to know when to start running. Infinity stops the run-up. */
  expectBall(seconds: number, pace: number): void {
    this.timing.expect(seconds, pace);
  }

  /** Forgets the last ball, for when somebody jumps to another part of a replay. */
  reset(): void {
    this.plan = null;
    this.before = null;
    this.timing.reset();
    this.burst = null;
  }

  cheer(side: 0 | 1, how: number): void {
    if (!this.options.isStill) this.crowd.cheer(side, how);
  }

  /** The people where a six comes down get out of their seats, and paper flies. */
  celebrate(at: Point, colours: Tint[], isInCrowd: boolean): void {
    if (this.options.isStill) return;
    if (isInCrowd) this.crowd.land(at.x, at.z);
    this.burst = { at, colours, age: 0 };
  }

  start(): void {
    if (this.frame) return;
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  dispose(): void {
    this.stop();
    this.ground.dispose();
    this.crowd.dispose();
    this.capsules.dispose();
    this.shadows.geometry.dispose();
    (this.shadows.material as MeshBasicMaterial).dispose();
    this.shadows.dispose();
    this.renderer.dispose();
    // A browser only allows a few pictures like this at a time, so this one is given back at once.
    this.renderer.forceContextLoss();
  }

  private readonly loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop);
    const passed = now - this.lastFrame;
    if (passed < SHORTEST_FRAME_MS) return;
    this.lastFrame = now;
    this.saveEffort(passed);
    // After a hiccup the match goes on from where it was, and does not jump.
    this.drawFrame(Math.min(0.1, passed / 1000));
  };

  /** Fewer pixels, and in the end fewer people, for a device that can't keep up. */
  private saveEffort(passed: number): void {
    this.slowFrames = Math.max(0, this.slowFrames + (passed > 24 ? 1 : -0.5));
    if (this.slowFrames < 40) return;
    this.slowFrames = 0;
    if (this.sharpness <= LEAST_SHARP) {
      this.crowd.thinOut();
      return;
    }
    this.sharpness = Math.max(LEAST_SHARP, this.sharpness * 0.75);
    const { width, height, top, bottom } = this.size;
    this.resize(width, height, top, bottom);
  }

  private get moment(): Moment {
    const { plan, next, isMilestone, before } = this;
    const { time, runUp } = this.timing;
    const size = this.director.isFarAway ? 1.8 : 1;
    return { plan, time, runUp, next, isMilestone, size, before };
  }

  drawFrame(seconds: number): void {
    this.clock += seconds;
    this.timing.move(seconds);
    const { moment, clock, capsules } = this;
    const { plan, time, isMilestone } = moment;
    const { figures, striker, holder } = cast(moment, this.kits);
    const isPlaying = plan !== null && time < DEAD_BALL;

    capsules.begin();
    let shadows = 0;
    const shade = (x: number, z: number, size: number) => {
      if (shadows === MOST_SHADOWS) return;
      this.matrix.makeScale(size, 1, size).setPosition(x, 0.03, z);
      this.shadows.setMatrixAt(shadows++, this.matrix);
    };

    let ball = isPlaying ? ballAt(plan.path, time) : null;
    for (const [i, figure] of figures.entries()) {
      const hand = draw(capsules, figure, clock, i * 1.7);
      shade(figure.x, figure.z, 0.52 * SCALE * figure.size);
      if (figure === holder) ball = hand;
    }
    if (ball) this.drawBall(ball, isPlaying ? plan : null, shade);
    this.drawStumps();
    this.drawConfetti(seconds);
    capsules.end();
    this.shadows.count = shadows;
    this.shadows.instanceMatrix.needsUpdate = true;

    this.ground.boards.move(seconds);
    this.ground.ring.move(seconds);
    this.crowd.move(seconds, clock);
    const watched = ball ?? { x: 0, y: 1, z: 0 };
    this.director.move({ plan, time, ball: watched, striker, isMilestone }, seconds, clock);
    this.renderer.render(this.world, this.director.lens);
  }

  private drawBall(
    ball: Point,
    plan: Plan | null,
    shade: (x: number, z: number, size: number) => void,
  ): void {
    const { x, y, z } = this.director.lens.position;
    // Far away it would be smaller than a pixel.
    const radius = Math.max(0.14, Math.hypot(ball.x - x, ball.y - y, ball.z - z) * 0.0034);
    this.capsules.ball(ball, radius, WHITE);
    const { time } = this.timing;
    if (!plan || time < RELEASE) return;
    if (Math.hypot(ball.x, ball.z) < 70) shade(ball.x, ball.z, radius * 1.3);

    const last = plan.path.at(-1)!.end;
    let before = ball;
    for (let i = 1; i <= 7; i++) {
      const ago = time - i * 0.017;
      if (ago < RELEASE || ago > last) break;
      const point = ballAt(plan.path, ago);
      this.capsules.add(before, point, radius * (0.8 - i * 0.1), WHITE, false);
      before = point;
    }
  }

  private drawStumps(): void {
    const fallen = this.plan?.stumps;
    const { time } = this.timing;
    for (const side of [-1, 1] as const) {
      const isHit = fallen && (fallen.end === 'batter') === (side === -1);
      const since = isHit && time < DEAD_BALL + 0.2 ? Math.max(0, time - fallen.at) : 0;
      const colour = since > 0 && since % 0.24 < 0.14 ? CORAL : BUTTER;
      const lean = Math.min(1.15, since * 5) * side;
      for (const i of [-1, 0, 1]) {
        const foot = { x: i * 0.19, y: 0.06, z: side * STUMPS };
        const tilt = lean * (1 - Math.abs(i) * 0.35 - (i > 0 ? 0.2 : 0));
        const top = {
          x: foot.x + i * Math.min(0.35, since),
          y: 0.06 + Math.cos(tilt) * 1.02,
          z: foot.z + Math.sin(tilt) * 1.02,
        };
        this.capsules.add(foot, top, 0.06, colour);
      }
      for (const i of [-0.5, 0.5]) {
        const flight = Math.min(since, 0.75);
        const spin = flight * 13;
        const middle = {
          x: i * 0.19 + i * flight * 3.4,
          y: Math.max(0.08, 1.15 + flight * 4.2 - flight * flight * 7.6),
          z: side * (STUMPS + flight * 2.2),
        };
        const [dx, dy] = [Math.cos(spin) * 0.085, Math.sin(spin) * 0.085];
        this.capsules.add(
          { x: middle.x - dx, y: middle.y - dy, z: middle.z },
          { x: middle.x + dx, y: middle.y + dy, z: middle.z },
          0.045,
          since > 0 ? CORAL : BUTTER,
        );
      }
    }
  }

  private drawConfetti(seconds: number): void {
    const { burst } = this;
    if (!burst) return;
    burst.age += seconds;
    if (burst.age > 2.6) {
      this.burst = null;
      return;
    }
    const { at, colours, age } = burst;
    // Pieces in the stands have to be bigger, or nobody could see them from the pitch.
    const size = Math.hypot(at.x, at.z) > ROPE ? 0.2 : 0.08;
    for (let i = 0; i < CONFETTI; i++) {
      // Not random at all, but nobody can see a pattern in it.
      const angle = i * 2.399;
      const out = (2 + (i % 7) * 0.9) * (1 - Math.exp(-age * 2.4));
      const y = at.y + (6 + (i % 5) * 1.6) * (1 - Math.exp(-age * 3)) - age * age * 2.6;
      if (y < 0.1) continue;
      const x = at.x + Math.cos(angle) * out;
      const z = at.z + Math.sin(angle) * out;
      const turn = age * (5 + (i % 4)) + i;
      const [dx, dy] = [Math.cos(turn) * size, Math.sin(turn) * size];
      this.capsules.add(
        { x: x - dx, y: y - dy, z },
        { x: x + dx, y: y + dy, z },
        size * 0.6,
        colours[i % colours.length]!,
        false,
      );
    }
  }
}
