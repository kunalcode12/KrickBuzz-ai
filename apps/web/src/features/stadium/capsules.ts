import {
  BackSide,
  DynamicDrawUsage,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Side,
} from 'three';
import type { Point } from './plan';

/** Red, green and blue from 0 to 1. */
export type Tint = readonly [number, number, number];

export const tint = (hex: string): Tint => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/* A sphere that is cut in half and pulled apart between two points makes a stick with round ends. */
const VERTEX = /* glsl */ `
  attribute vec3 from;
  attribute vec3 to;
  attribute float radius;
  attribute float outlined;
  attribute vec3 tint;
  uniform float outline;
  varying vec3 facing;
  varying vec3 colour;

  void main() {
    vec3 along = to - from;
    float size = length(along);
    vec3 up = size > 0.0001 ? along / size : vec3(0.0, 1.0, 0.0);
    vec3 side = normalize(cross(up, abs(up.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    mat3 turn = mat3(side, up, cross(side, up));

    vec3 middle = mix(from, to, step(0.0, position.y));
    float away = -(viewMatrix * vec4(middle, 1.0)).z;
    float thick = outline > 0.0 ? (radius + outline * away) * outlined : radius;
    vec3 place = middle + turn * position * thick;

    /* The light comes over the shoulder of whoever is looking. */
    facing = mat3(viewMatrix) * turn * position;
    colour = tint;
    gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
  }
`;

/** Two flat tones, one for the side in the light and one for the shade, like the drawings. */
const FRAGMENT = /* glsl */ `
  uniform vec3 light;
  uniform float shade;
  varying vec3 facing;
  varying vec3 colour;

  void main() {
    float lit = smoothstep(-0.05, 0.05, dot(normalize(facing), light));
    gl_FragColor = vec4(colour * mix(shade, 1.0, lit), 1.0);
  }
`;

/** The same shapes a little bigger and seen from the inside, which leaves a dark line around them. */
const INK = /* glsl */ `
  uniform vec3 ink;
  void main() {
    gl_FragColor = vec4(ink, 1.0);
  }
`;

const LINE_WIDTH = 0.0016;

/**
 * Draws every player, bat, ball and stump in two calls. The list is written from scratch for every
 * frame, which is simple and costs next to nothing for a few hundred sticks.
 */
export class Capsules {
  readonly object = new Group();
  private readonly geometry = new InstancedBufferGeometry();
  private readonly materials: ShaderMaterial[];
  private readonly from: InstancedBufferAttribute;
  private readonly to: InstancedBufferAttribute;
  private readonly radius: InstancedBufferAttribute;
  private readonly outlined: InstancedBufferAttribute;
  private readonly tints: InstancedBufferAttribute;
  private count = 0;

  constructor(
    private readonly most: number,
    ink: Tint,
  ) {
    const sphere = new SphereGeometry(1, 10, 6);
    this.geometry.index = sphere.index;
    this.geometry.setAttribute('position', sphere.getAttribute('position'));
    const list = (name: string, size: number) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(most * size), size);
      attribute.setUsage(DynamicDrawUsage);
      this.geometry.setAttribute(name, attribute);
      return attribute;
    };
    this.from = list('from', 3);
    this.to = list('to', 3);
    this.radius = list('radius', 1);
    this.outlined = list('outlined', 1);
    this.tints = list('tint', 3);

    const material = (fragmentShader: string, side: Side, outline: number) =>
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader,
        side,
        uniforms: {
          outline: { value: outline },
          light: { value: new Vector3(-0.4, 0.75, 0.55).normalize() },
          shade: { value: 0.78 },
          ink: { value: new Vector3(...ink) },
        },
      });
    this.materials = [material(FRAGMENT, FrontSide, 0), material(INK, BackSide, LINE_WIDTH)];
    for (const one of this.materials) {
      const mesh = new Mesh(this.geometry, one);
      // Its size is only known to the graphics card, so it can't be left out when out of view.
      mesh.frustumCulled = false;
      this.object.add(mesh);
    }
  }

  begin(): void {
    this.count = 0;
  }

  add(from: Point, to: Point, radius: number, [r, g, b]: Tint, hasOutline = true): void {
    if (this.count === this.most) return;
    const i = this.count++;
    this.from.setXYZ(i, from.x, from.y, from.z);
    this.to.setXYZ(i, to.x, to.y, to.z);
    this.radius.setX(i, radius);
    this.outlined.setX(i, hasOutline ? 1 : 0);
    this.tints.setXYZ(i, r, g, b);
  }

  ball(at: Point, radius: number, colour: Tint): void {
    this.add(at, at, radius, colour);
  }

  end(): void {
    this.geometry.instanceCount = this.count;
    for (const list of [this.from, this.to, this.radius, this.outlined, this.tints])
      list.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}
