import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type Material,
} from 'three';
import type { Look } from './look';
import { ROPE, STANDS, STUMPS } from './plan';

/* The grass, the lines and the pitch in one go. Nothing is stored as a picture, so it stays sharp. */
const GRASS_VERTEX = /* glsl */ `
  varying vec2 place;
  void main() {
    place = position.xy * vec2(1.0, -1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GRASS_FRAGMENT = /* glsl */ `
  varying vec2 place;
  uniform vec3 light;
  uniform vec3 dark;
  uniform vec3 edge;
  uniform vec3 pitch;
  uniform vec3 lines;
  uniform float isNight;

  const float STUMPS = ${STUMPS.toFixed(2)};
  const float ROPE = ${ROPE.toFixed(1)};

  float band(float distance, float wide) {
    float soft = fwidth(distance);
    return 1.0 - smoothstep(wide - soft, wide + soft, abs(distance));
  }

  float box(vec2 at, vec2 size) {
    vec2 away = abs(at) - size;
    float distance = max(away.x, away.y);
    float soft = fwidth(distance);
    return 1.0 - smoothstep(-soft, soft, distance);
  }

  /* One mown stripe up, one down. Far away they melt together instead of flickering. */
  float mown(float along, float wide) {
    float wave = sin(along * 3.14159 / wide);
    float soft = fwidth(along) * 3.14159 / wide;
    return mix(0.5, smoothstep(-soft, soft, wave), clamp(1.4 - soft, 0.0, 1.0));
  }

  void main() {
    float away = length(place);
    vec3 colour = mix(dark, light, mown(place.x, 6.5) * 0.6 + mown(place.y + 3.0, 6.5) * 0.4);

    /* The circle the fielders have to stay in is two half circles around the stumps. */
    float ring = length(vec2(place.x, max(abs(place.y) - STUMPS, 0.0))) - 27.4;
    colour = mix(colour, colour * 1.07, 1.0 - smoothstep(-0.2, 0.2, ring));
    colour = mix(colour, lines, band(ring, 0.16) * 0.75);
    colour = mix(colour, edge, smoothstep(ROPE - 0.1, ROPE + 0.1, away));

    vec2 half_ = abs(place);
    colour = mix(colour, mix(colour, pitch, 0.35), box(place, vec2(6.0, 14.5)));
    colour = mix(colour, pitch, box(place, vec2(1.75, STUMPS + 1.6)));
    float crease = box(half_ - vec2(0.0, STUMPS - 1.22), vec2(1.75, 0.045));
    crease = max(crease, box(half_ - vec2(0.0, STUMPS), vec2(1.5, 0.045)));
    crease = max(crease, box(half_ - vec2(1.32, STUMPS - 0.1), vec2(0.045, 1.25)));
    colour = mix(colour, lines, crease);

    /* The floodlights are brightest in the middle. */
    colour *= mix(1.0, 1.12 - 0.42 * smoothstep(8.0, 74.0, away), isNight);
    gl_FragColor = vec4(colour, 1.0);
  }
`;

/** A small picture that is drawn once and then repeated all over something big. */
function pattern(
  width: number,
  height: number,
  paint: (pen: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  paint(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Rows of seats, seen from far away. */
const seats = ([light, dark]: readonly [string, string]) =>
  pattern(4, 64, (pen) => {
    pen.fillStyle = light;
    pen.fillRect(0, 0, 4, 64);
    pen.fillStyle = dark;
    pen.fillRect(0, 0, 4, 26);
  });

/** Floodlights in a row under the edge of the roof. */
const lamps = (isNight: boolean) =>
  pattern(64, 32, (pen) => {
    pen.fillStyle = '#17181a';
    pen.fillRect(0, 0, 64, 32);
    pen.fillStyle = isNight ? '#fffbe8' : '#d9e6ea';
    for (const x of [6, 34]) {
      pen.beginPath();
      pen.roundRect(x, 7, 20, 18, 5);
      pen.fill();
    }
  });

/** The shine around a floodlight at night. */
const shine = () =>
  pattern(64, 64, (pen) => {
    const light = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, 'rgb(255 250 225 / 0.85)');
    light.addColorStop(0.25, 'rgb(255 240 200 / 0.28)');
    light.addColorStop(1, 'rgb(255 240 200 / 0)');
    pen.fillStyle = light;
    pen.fillRect(0, 0, 64, 64);
  });

/** Runs around the ground with words on it. The words are only drawn again when they change. */
class Banner {
  readonly mesh: Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new CanvasTexture(this.canvas);
  private text = '';

  constructor(
    radius: number,
    y: number,
    height: number,
    private readonly font: string,
    private readonly speed: number,
  ) {
    this.canvas.width = 1024;
    this.canvas.height = 64;
    this.texture.wrapS = RepeatWrapping;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = SRGBColorSpace;
    // Seen from the inside the letters would be mirrored, so they run the other way round.
    this.texture.repeat.set(-Math.round((2 * Math.PI * radius) / (height * 16)), 1);
    this.mesh = new Mesh(
      new CylinderGeometry(radius, radius, height, 96, 1, true),
      new MeshBasicMaterial({ map: this.texture, side: BackSide, toneMapped: false }),
    );
    this.mesh.position.y = y;
  }

  show(words: string[], background: string, ink: string): void {
    const text = [...words, background].join();
    if (text === this.text) return;
    this.text = text;
    const { width, height } = this.canvas;
    const pen = this.canvas.getContext('2d')!;
    pen.fillStyle = background;
    pen.fillRect(0, 0, width, height);
    pen.fillStyle = ink;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = `600 46px ${this.font}`;
    for (const [i, word] of words.entries())
      pen.fillText(word, ((i + 0.5) * width) / words.length, height / 2 + 3, width / words.length);
    this.texture.needsUpdate = true;
  }

  move(seconds: number): void {
    this.texture.offset.x = (this.texture.offset.x + seconds * this.speed) % 1;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

export interface ScreenText {
  title: string;
  score: string;
  detail: string;
  /** A single word that fills the whole screen for a moment. */
  big: { word: string; background: string } | null;
  colour: string;
}

/** The big screen over the far stand, with another one opposite. */
class BigScreen {
  readonly object = new Group();
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new CanvasTexture(this.canvas);
  private shown = '';

  constructor(private readonly font: string) {
    this.canvas.width = 512;
    this.canvas.height = 224;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = SRGBColorSpace;
    const [width, height] = [27, 11.8];
    const face = new MeshBasicMaterial({ map: this.texture, toneMapped: false });
    const frame = new MeshBasicMaterial({ color: '#17181a' });
    for (const side of [-1, 1]) {
      const screen = new Group();
      const picture = new Mesh(flat(width, height), face);
      const back = new Mesh(flat(width + 1.2, height + 1.2), frame);
      back.position.z = -0.1;
      screen.add(back, picture);
      screen.position.set(0, 17.4, side * 86.5);
      screen.rotation.y = side < 0 ? 0 : Math.PI;
      this.object.add(screen);
    }
  }

  show(text: ScreenText): void {
    const key = JSON.stringify(text);
    if (key === this.shown) return;
    this.shown = key;
    const { width, height } = this.canvas;
    const pen = this.canvas.getContext('2d')!;
    const write = (words: string, size: number, y: number, colour: string) => {
      pen.font = `600 ${size}px ${this.font}`;
      pen.fillStyle = colour;
      pen.fillText(words, width / 2, y, width - 32);
    };
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    if (text.big) {
      pen.fillStyle = text.big.background;
      pen.fillRect(0, 0, width, height);
      write(text.big.word, 170, height / 2 + 12, '#17181a');
    } else {
      pen.fillStyle = '#17181a';
      pen.fillRect(0, 0, width, height);
      pen.fillStyle = text.colour;
      pen.fillRect(0, 0, width, 12);
      write(text.title, 36, 46, '#ffffff');
      write(text.score, 108, 118, text.colour);
      write(text.detail, 32, 194, '#ffffff');
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

function flat(width: number, height: number): BufferGeometry {
  const [x, y] = [width / 2, height / 2];
  const geometry = new BufferGeometry();
  const corners = new Float32Array([-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0]);
  geometry.setAttribute('position', new BufferAttribute(corners, 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/** The rows people sit on, from the front to the back: distance from the middle and height. */
export const ROWS: readonly (readonly [radius: number, height: number])[] = [
  ...Array.from({ length: 7 }, (_, i) => [STANDS + 1.3 + i * 1.6, 1.75 + i * 0.86] as const),
  ...Array.from({ length: 7 }, (_, i) => [STANDS + 14.6 + i * 1.6, 11.2 + i * 1.12] as const),
];

const outline = (points: readonly (readonly [number, number])[]) =>
  points.map(([x, y]) => new Vector2(x, y));

/** Everything that doesn't move, plus the boards and screens around it. */
export class Ground {
  readonly object = new Group();
  readonly boards: Banner;
  readonly ring: Banner;
  readonly screen: BigScreen;
  private readonly textures: CanvasTexture[] = [];

  constructor(look: Look, font: string, isSmall: boolean) {
    const colour = (hex: string) => new Color(hex).convertLinearToSRGB();
    const grass = new Mesh(
      new CircleGeometry(STANDS + 0.5, 96),
      new ShaderMaterial({
        vertexShader: GRASS_VERTEX,
        fragmentShader: GRASS_FRAGMENT,
        uniforms: {
          light: { value: colour(look.grass[0]) },
          dark: { value: colour(look.grass[1]) },
          edge: { value: colour(look.edge) },
          pitch: { value: colour(look.pitch) },
          lines: { value: colour(look.lines) },
          isNight: { value: look.isNight ? 1 : 0 },
        },
      }),
    );
    grass.rotation.x = -Math.PI / 2;

    const around = isSmall ? 72 : 96;
    const plain = (hex: string) => new MeshBasicMaterial({ color: hex, side: DoubleSide });
    const lathe = (material: Material, ...points: (readonly [number, number])[]) =>
      new Mesh(new LatheGeometry(outline(points), around), material);
    const rows = this.keep(seats(look.steps));
    rows.repeat.set(1, 7);
    const seating = new MeshBasicMaterial({ map: rows, side: DoubleSide });
    const lights = this.keep(lamps(look.isNight));
    lights.repeat.set(110, 1);
    const lit = new MeshBasicMaterial({ map: lights, side: DoubleSide, fog: false });

    const rope = new Mesh(new TorusGeometry(ROPE, 0.2, 6, 160), plain('#ffffff'));
    rope.rotation.x = -Math.PI / 2;
    rope.position.y = 0.2;

    const wall = plain(look.wall);
    const stands = [
      lathe(wall, [STANDS, 0], [STANDS, 1.5]),
      lathe(seating, [STANDS, 1.5], [STANDS + 12, 7.6]),
      lathe(plain('#17181a'), [STANDS + 12, 7.6], [STANDS + 12.4, 9]),
      lathe(seating, [STANDS + 13, 10.9], [STANDS + 25, 19.2]),
      lathe(wall, [STANDS + 25, 19.2], [STANDS + 25, 25]),
      lathe(plain(look.roof), [STANDS + 27, 24.6], [STANDS + 12, 28]),
      lathe(lit, [STANDS + 12, 28], [STANDS + 11.7, 26.1]),
    ];

    this.boards = new Banner(68.4, 0.75, 1.3, font, 0.012);
    this.ring = new Banner(STANDS + 12.7, 9.9, 1.9, font, -0.02);
    this.screen = new BigScreen(font);
    this.object.add(grass, rope, ...stands);
    this.object.add(this.boards.mesh, this.ring.mesh, this.screen.object);
    if (look.isNight) this.object.add(...this.floodlights());
  }

  private keep(texture: CanvasTexture): CanvasTexture {
    this.textures.push(texture);
    return texture;
  }

  private floodlights(): Sprite[] {
    const material = new SpriteMaterial({
      map: this.keep(shine()),
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    return Array.from({ length: 14 }, (_, i) => {
      const angle = ((i + 0.5) / 14) * 2 * Math.PI;
      const light = new Sprite(material);
      light.position.set(Math.sin(angle) * (STANDS + 11), 27, Math.cos(angle) * (STANDS + 11));
      light.scale.setScalar(26);
      return light;
    });
  }

  dispose(): void {
    this.boards.dispose();
    this.ring.dispose();
    this.screen.dispose();
    for (const texture of this.textures) texture.dispose();
    this.object.traverse((child) => {
      if (!(child instanceof Mesh || child instanceof Sprite)) return;
      (child.geometry as BufferGeometry).dispose();
      (child.material as Material).dispose();
    });
  }
}
