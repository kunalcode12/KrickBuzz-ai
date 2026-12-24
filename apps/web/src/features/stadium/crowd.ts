import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Tint } from './capsules';
import { ROWS } from './ground';
import type { Look } from './look';

/*
 * A few thousand people in one call. Each is a flat little drawing that always faces the camera:
 * a head, a shirt, and arms or a flag that go up when their side has something to be happy about.
 */

const VERTEX = /* glsl */ `
  attribute vec3 seat;
  attribute float side;
  attribute float seed;
  uniform float time;
  uniform vec2 joy;
  uniform vec3 landing;
  uniform float full;
  varying vec2 at;
  varying float mood;
  varying float who;
  varying float supports;
  varying float isBack;
  varying float isClose;

  void main() {
    at = uv;
    who = seed;
    supports = side;
    /* Whoever sits where a six comes down jumps up first, whatever side they are on. */
    float near = landing.z * (1.0 - smoothstep(4.0, 13.0, distance(seat.xz, landing.xy)));
    mood = clamp(max(side < 0.5 ? joy.x : joy.y, near) * 1.5 - seed * 0.5, 0.0, 1.0);
    float hop = abs(sin(time * (6.5 + seed * 3.0) + seed * 40.0)) * mood;
    float sway = sin(time * (0.7 + seed) + seed * 60.0) * 0.06;

    /* Everybody looks at the pitch, so from behind there is only hair to see. */
    vec2 away = cameraPosition.xz - seat.xz;
    isBack = step(0.0, dot(seat.xz, away));

    /* From a seat in the stands the heads in front reach a bit into the picture. */
    isClose = 1.0 - smoothstep(9.0, 14.0, length(away));
    float up = 0.95 + hop * mix(0.75, 0.4, isClose) + isClose * 0.7;

    vec4 middle = viewMatrix * vec4(seat + vec3(0.0, up, 0.0), 1.0);
    middle.xy += vec2(position.x * 2.5 + sway * (position.y + 0.5), position.y * 2.9 + 0.35);
    /* Whoever sits right in front of the camera would hide everything. */
    if (length(away) < 2.4 || seed > full) middle.y -= 1000.0;
    gl_Position = projectionMatrix * middle;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 colours[2];
  uniform vec3 ink;
  uniform float bright;
  uniform float time;
  uniform float isNight;
  varying vec2 at;
  varying float mood;
  varying float who;
  varying float supports;
  varying float isBack;
  varying float isClose;

  float stick(vec2 p, vec2 a, vec2 b) {
    vec2 along = b - a;
    float part = clamp(dot(p - a, along) / dot(along, along), 0.0, 1.0);
    return length(p - a - along * part);
  }

  float random(float n) {
    return fract(sin(n * 91.345) * 47453.5453);
  }

  void main() {
    vec2 p = (at - vec2(0.5, 0.0)) * vec2(2.5, 2.9);
    float line = clamp(fwidth(p.y) * 2.2, 0.025, 0.09);
    vec3 shirt = supports < 0.5 ? colours[0] : colours[1];
    float kind = random(who * 7.0);
    if (kind > 0.8) shirt = vec3(0.97);
    else if (kind > 0.7) shirt = mix(shirt, ink, 0.55);

    float body = stick(p, vec2(0.0, 0.25), vec2(0.0, 0.95)) - 0.4;
    float head = length(p - vec2(0.0, 1.62)) - 0.32;
    vec2 hand = vec2(0.62, mix(0.7, 2.25, mood));
    float arms = min(
      stick(p, vec2(0.34, 1.05), hand),
      stick(p, vec2(-0.34, 1.05), vec2(-hand.x, hand.y))
    ) - 0.12;
    if (mood < 0.15) arms = 1.0;

    /* One in nine has brought a flag. */
    float wave = sin(p.x * 5.0 + time * 9.0 + who * 20.0) * 0.07;
    vec2 cloth = abs(p - vec2(0.62, 2.42 + wave)) - vec2(0.52, 0.3);
    bool hasFlag = random(who * 3.0) > 0.89 && mood > 0.3 && isClose == 0.0;
    float flag = hasFlag ? max(cloth.x, cloth.y) : 1.0;

    float shape = min(min(body, head), min(arms, flag));
    float soft = fwidth(shape) * 0.75;
    float cover = 1.0 - smoothstep(-soft, soft, shape - line);
    if (cover < 0.05) discard;

    vec3 skin = mix(vec3(0.86, 0.64, 0.47), vec3(0.5, 0.32, 0.22), random(who * 13.0));
    vec3 colour = shirt;
    if (arms < body && arms < 0.02) colour = skin;
    if (head < 0.0) colour = skin;
    if (head < 0.0 && p.y > 1.68 - isBack) colour = random(who * 5.0) > 0.55 ? shirt * 0.8 : ink * 1.6;
    if (flag < 0.0) colour = shirt;
    colour *= bright;
    colour = mix(colour, ink, smoothstep(-soft, soft, shape));

    /* Phones taking pictures. */
    float flash = step(0.9988, random(who + floor(time * 5.0) * 0.137));
    colour = mix(colour, vec3(1.0), flash * isNight);
    gl_FragColor = vec4(colour, cover);
  }
`;

/** Always the same crowd, whoever looks at it. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

export class Crowd {
  readonly mesh: Mesh;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly joy = new Vector2();
  private readonly wanted = new Vector2();
  private readonly landing = new Vector3();

  constructor(look: Look, isSmall: boolean) {
    const plane = new PlaneGeometry(1, 1);
    this.geometry.index = plane.index;
    this.geometry.setAttribute('position', plane.getAttribute('position'));
    this.geometry.setAttribute('uv', plane.getAttribute('uv'));

    const random = randomFrom(11);
    const seats: number[] = [];
    const sides: number[] = [];
    const seeds: number[] = [];
    const wide = isSmall ? 2.3 : 2;
    for (const [radius, height] of ROWS) {
      const people = Math.floor((2 * Math.PI * radius) / wide);
      const turn = random();
      for (let i = 0; i < people; i++) {
        const angle = ((i + turn + (random() - 0.5) * 0.3) / people) * 2 * Math.PI;
        const isBehindScreen = height > 9 && Math.abs(Math.sin(angle)) < 0.17;
        if (random() < 0.1 || isBehindScreen) continue;
        seats.push(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
        // Fans of one team mostly sit on one half, with a few of the others in between.
        sides.push(random() < 0.5 + Math.sin(angle) * 0.42 ? 1 : 0);
        seeds.push(random());
      }
    }
    // From the back to the front as seen from the camera, so that nobody is cut out of the one behind.
    const order = seeds.map((_, i) => i).sort((a, b) => seats[a * 3 + 2]! - seats[b * 3 + 2]!);
    const pick = (list: number[], size: number) =>
      new InstancedBufferAttribute(
        new Float32Array(order.flatMap((i) => list.slice(i * size, i * size + size))),
        size,
      );
    this.geometry.setAttribute('seat', pick(seats, 3));
    this.geometry.setAttribute('side', pick(sides, 1));
    this.geometry.setAttribute('seed', pick(seeds, 1));
    this.geometry.instanceCount = seeds.length;

    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      uniforms: {
        time: { value: 0 },
        joy: { value: this.joy },
        landing: { value: this.landing },
        full: { value: 1 },
        colours: { value: [new Vector3(1, 1, 1), new Vector3(1, 1, 1)] },
        ink: { value: new Vector3(0.09, 0.094, 0.1) },
        bright: { value: look.crowd },
        isNight: { value: look.isNight ? 1 : 0 },
      },
    });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  setColours(home: Tint, away: Tint): void {
    const [first, second] = this.material.uniforms.colours!.value as [Vector3, Vector3];
    first.set(...home);
    second.set(...away);
  }

  /** Half of them go home, which saves a slow device a lot of work. */
  thinOut(): void {
    this.material.uniforms.full!.value = 0.5;
  }

  /** From 0, sitting down, to 1, out of their seats. It wears off by itself. */
  cheer(side: 0 | 1, how: number): void {
    if (side === 0) this.wanted.x = Math.max(this.wanted.x, how);
    else this.wanted.y = Math.max(this.wanted.y, how);
  }

  /** The ball is about to come down among them. */
  land(x: number, z: number): void {
    this.landing.set(x, z, 1);
  }

  move(seconds: number, clock: number): void {
    this.material.uniforms.time!.value = clock;
    this.joy.lerp(this.wanted, Math.min(1, seconds * 7));
    this.wanted.multiplyScalar(Math.max(0, 1 - seconds * 0.55));
    if (this.wanted.lengthSq() < 0.02) this.wanted.set(0, 0);
    this.landing.z = Math.max(0, this.landing.z - seconds * 0.6);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
