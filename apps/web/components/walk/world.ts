// The things in the scene as geometry: the hill, the sidewalk, the lamps, the places and the people.
import * as T from 'three';
import type { Motion, Skeleton } from './gait';
import { ground, mix, pathX, pathY, START, TOP, type Vec } from './climb';

export function random(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

type Slot = [at: number, size: number, type: 'i2' | 'u1' | 'u2' | 'u4' | 'f4'];
const TYPES = {
  i2: Int16Array,
  u1: Uint8Array,
  u2: Uint16Array,
  u4: Uint32Array,
  f4: Float32Array,
};

/**
 * Our own small file: a JSON head and the arrays behind it, all of it gzipped. It is unpacked here
 * because servers do not compress files of a kind they do not know.
 */
async function open<Head>(name: string) {
  const answer = await fetch(`/walk/${name}.bin`);
  if (!answer.ok || !answer.body) throw new Error(`${name}.bin: ${answer.status}`);
  const unpacked = answer.body.pipeThrough(new DecompressionStream('gzip'));
  const buffer = await new Response(unpacked).arrayBuffer();
  const length = new Uint32Array(buffer, 0, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as Head;
  const read = ([at, size, type]: Slot) => new TYPES[type](buffer, 4 + length + at, size);
  return { head, read };
}

function solid(position: Float32Array, tint: Uint8Array, index: ArrayLike<number>) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(position, 3));
  g.setAttribute('tint', new T.BufferAttribute(tint, 4, true));
  g.setIndex(new T.BufferAttribute(new Uint32Array(index), 1));
  return g;
}
const metres = (packed: ArrayLike<number>, scale: number) =>
  Float32Array.from(packed, (value) => (value / 32767) * scale);

interface PlaceHead {
  scale: number;
  pos: Slot;
  col: Slot;
  idx: Slot;
  size: number[];
}
export interface Model {
  geometry: T.BufferGeometry;
  tall: number;
}
export async function loadPlaces(): Promise<Record<string, Model>> {
  const { head, read } = await open<{ places: Record<string, PlaceHead> }>('places');
  return Object.fromEntries(
    Object.entries(head.places).map(([name, one]) => [
      name,
      {
        geometry: solid(
          metres(read(one.pos), one.scale),
          read(one.col) as Uint8Array,
          read(one.idx),
        ),
        tall: one.size[4],
      },
    ]),
  );
}

/** Every point and colour twice: at the younger end of this body's years, and at the older. */
interface PersonHead extends Skeleton {
  scale: number;
  pos: Slot;
  pos2: Slot;
  col: Slot;
  col2: Slot;
  joint: Slot;
  weight: Slot;
  idx: Slot;
}
export interface Person {
  geometry: T.BufferGeometry;
  head: PersonHead;
}
export async function loadMotion(): Promise<Motion> {
  const answer = await fetch('/walk/walk.json');
  if (!answer.ok) throw new Error(`walk.json: ${answer.status}`);
  return (await answer.json()) as Motion;
}
export async function loadPerson(name: string): Promise<Person> {
  const { head, read } = await open<PersonHead>(name);
  const geometry = solid(
    metres(read(head.pos), head.scale),
    read(head.col) as Uint8Array,
    read(head.idx),
  );
  geometry.setAttribute('position2', new T.BufferAttribute(metres(read(head.pos2), head.scale), 3));
  geometry.setAttribute('tint2', new T.BufferAttribute(read(head.col2) as Uint8Array, 4, true));
  geometry.setAttribute('joint', new T.BufferAttribute(read(head.joint) as Uint8Array, 4));
  geometry.setAttribute('weight', new T.BufferAttribute(read(head.weight) as Uint8Array, 4, true));
  return { geometry, head };
}

/** Collects boxes and strips of one colour each into a single mesh. */
export class Kit {
  private readonly position: number[] = [];
  private readonly tint: number[] = [];
  private readonly index: number[] = [];

  face(points: Vec[], colour: number, glow = 0) {
    const first = this.position.length / 3;
    for (const point of points) {
      this.position.push(...point);
      this.tint.push(colour >> 16, (colour >> 8) & 255, colour & 255, glow);
    }
    for (let i = 1; i < points.length - 1; i += 1) this.index.push(first, first + i, first + i + 1);
  }

  /** A slab from its four top corners, going down. */
  slab(top: Vec[], deep: number, colour: number) {
    this.face(top, colour);
    top.forEach((a, i) => {
      const b = top[(i + 1) % top.length];
      this.face([a, [a[0], a[1] - deep, a[2]], [b[0], b[1] - deep, b[2]], b], colour);
    });
  }

  /** A turned shape: [radius, height] from the bottom up. */
  turned(at: Vec, profile: [number, number][], sides: number, colour: number, glow = 0) {
    const ring = (r: number, y: number, k: number): Vec => {
      const a = (k / sides) * Math.PI * 2;
      return [at[0] + r * Math.cos(a), at[1] + y, at[2] + r * Math.sin(a)];
    };
    for (let i = 0; i < profile.length - 1; i += 1)
      for (let k = 0; k < sides; k += 1)
        this.face(
          [
            ring(...profile[i], k),
            ring(...profile[i], k + 1),
            ring(...profile[i + 1], k + 1),
            ring(...profile[i + 1], k),
          ],
          colour,
          glow,
        );
  }

  done() {
    return solid(new Float32Array(this.position), new Uint8Array(this.tint), this.index);
  }
}

export function hill() {
  const steps = (reach: number, near: number, count: number) =>
    Array.from(
      { length: count },
      (_, i) => near * i + (reach - near * count) * (i / (count - 1)) ** 4,
    );
  const side = steps(900, 0.9, 46);
  const xs = [
    ...side
      .slice(1)
      .reverse()
      .map((v) => -v),
    ...side,
  ];
  const zs = [
    ...steps(900, 1.4, 40)
      .slice(1)
      .reverse()
      .map((v) => -40 - v),
    ...Array.from({ length: 118 }, (_, i) => -40 + i),
    ...steps(400, 2, 14).map((v) => 78 + v),
  ];
  const position: number[] = [];
  const index: number[] = [];
  xs.forEach((x, i) =>
    zs.forEach((z, j) => {
      position.push(x, ground(x, z), z);
      if (!i || !j) return;
      const a = i * zs.length + j;
      index.push(a, a - 1, a - zs.length, a - 1, a - zs.length - 1, a - zs.length);
    }),
  );
  return solid(
    new Float32Array(position),
    new Uint8Array((position.length / 3) * 4).fill(255).map((v, i) => (i % 4 === 3 ? 0 : v)),
    index,
  );
}

const GREYS = [0x949aa3, 0x858c96, 0xa1a7af, 0x8d939c];

/** Grey slabs, a hair out of true, all the way up the hill to a round lookout. */
export function sidewalk() {
  const kit = new Kit();
  const roll = random(3);
  const wide = 3.6;
  const point = (z: number, off: number, up = 0): Vec => {
    const turn = pathX(z - 0.5) - pathX(z + 0.5);
    const n = Math.hypot(turn, 1);
    const along = z + (off * turn) / n;
    return [pathX(z) + off / n, pathY(along) + up, along];
  };
  const rows = Math.round((START + 10) / 1.15);
  for (let r = 0; r < rows; r += 1) {
    const from = mix(START + 13, 3.1, r / rows) - 0.012;
    const to = mix(START + 13, 3.1, (r + 1) / rows) + 0.012;
    const shift = r % 2 ? 0.6 : 0;
    for (let c = -1; c < 3; c += 1) {
      const a = Math.max(-wide / 2, -wide / 2 + c * 1.2 + shift) + 0.012;
      const b = Math.min(wide / 2, -wide / 2 + (c + 1) * 1.2 + shift) - 0.012;
      if (b - a < 0.05) continue;
      const lift = () => (roll() - 0.5) * 0.004;
      const top = [
        point(from, a, lift()),
        point(from, b, lift()),
        point(to, b, lift()),
        point(to, a, lift()),
      ];
      kit.slab(top, 0.16, GREYS[Math.floor(roll() * 4)]);
    }
    for (const s of [-1, 1]) {
      const edge = (s * wide) / 2;
      const top = [
        point(from, edge + s * 0.02, 0.07),
        point(from, edge + s * 0.26, 0.07),
        point(to, edge + s * 0.26, 0.07),
        point(to, edge + s * 0.02, 0.07),
      ];
      kit.slab(s > 0 ? top : top.reverse(), 0.35, 0xafb5bd);
    }
  }
  // The lookout: rings of stone, and a low step round the far edge.
  const spoke = (r: number, a: number, up = 0): Vec => [
    r * Math.sin(a),
    TOP + up,
    -r * Math.cos(a),
  ];
  for (let ring = 0; ring < 4; ring += 1) {
    const count = 8 + ring * 5;
    for (let k = 0; k < count; k += 1) {
      const a = (k / count) * Math.PI * 2 + 0.006;
      const b = ((k + 1) / count) * Math.PI * 2 - 0.006;
      const inner = ring * 0.86 + 0.012;
      const outer = (ring + 1) * 0.86 - 0.012;
      kit.slab(
        [spoke(inner, a), spoke(inner, b), spoke(outer, b), spoke(outer, a)],
        0.3,
        GREYS[Math.floor(roll() * 4)],
      );
    }
  }
  for (let k = -11; k < 11; k += 1) {
    const a = k * 0.17 + 0.008;
    const b = (k + 1) * 0.17 - 0.008;
    kit.slab(
      [spoke(3.46, a, 0.2), spoke(3.46, b, 0.2), spoke(3.8, b, 0.2), spoke(3.8, a, 0.2)],
      0.6,
      0xafb5bd,
    );
  }
  return kit.done();
}

export const LAMPS: Vec[] = [
  [57, -1],
  [46, 1],
  [34, -1],
  [20.5, 1],
  [11.5, -1],
  [4, 1],
].map(([z, side]) => {
  const x = pathX(z) + side * 2.6;
  return [x, ground(x, z), z];
});
export function lamps() {
  const kit = new Kit();
  for (const at of LAMPS) {
    kit.turned(
      at,
      [
        [0.17, 0],
        [0.17, 0.14],
        [0.1, 0.24],
        [0.08, 0.75],
        [0.11, 0.82],
        [0.05, 0.92],
        [0.045, 3.1],
        [0.09, 3.16],
        [0.04, 3.26],
      ],
      10,
      0x2d3a4c,
    );
    kit.turned(
      at,
      [
        [0.1, 3.28],
        [0.19, 3.7],
      ],
      6,
      0xffe9c0,
      255,
    );
    kit.turned(
      at,
      [
        [0.23, 3.7],
        [0.1, 3.9],
        [0.03, 4.03],
        [0, 4.1],
      ],
      6,
      0x2d3a4c,
    );
  }
  return kit.done();
}

/** One metre long, hanging from the grip; the crook is on top. */
export function cane() {
  const kit = new Kit();
  kit.turned(
    [0, -1, 0],
    [
      [0.012, 0],
      [0.013, 1.02],
    ],
    7,
    0x5a3420,
  );
  for (let i = 0; i < 9; i += 1) {
    const at = (k: number): Vec => {
      const a = (k / 9) * Math.PI;
      return [0, 0.02 + 0.055 * Math.sin(a), 0.055 - 0.055 * Math.cos(a)];
    };
    const [a, b] = [at(i), at(i + 1)];
    for (const [x, y] of [
      [0.013, 0],
      [-0.013, 0],
      [0, 0.013],
      [0, -0.013],
    ])
      kit.face(
        [
          [a[0] - y, a[1] - x, a[2]],
          [a[0] + x, a[1] + y, a[2]],
          [b[0] + x, b[1] + y, b[2]],
          [b[0] - y, b[1] - x, b[2]],
        ],
        0x5a3420,
      );
  }
  return kit.done();
}

/** Old leather, brass corners and stickers; hangs from its handle. */
export function suitcase() {
  const kit = new Kit();
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, colour: number) =>
    kit.slab(
      [
        [x - w / 2, y + h / 2, z - d / 2],
        [x + w / 2, y + h / 2, z - d / 2],
        [x + w / 2, y + h / 2, z + d / 2],
        [x - w / 2, y + h / 2, z + d / 2],
      ],
      h,
      colour,
    );
  box(0, -0.26, 0, 0.16, 0.36, 0.52, 0x8a4a2c);
  for (const z of [-0.16, 0.16]) box(0, -0.26, z, 0.172, 0.372, 0.035, 0x4a3226);
  for (const y of [-0.42, -0.1])
    for (const z of [-0.238, 0.238]) box(0, y, z, 0.174, 0.05, 0.05, 0xd9a441);
  for (const s of [-1, 1])
    [
      [-0.2, 0.05, 0xd8321f],
      [-0.33, -0.06, 0xe6dcc6],
      [-0.22, -0.09, 0x7fb8a4],
    ].forEach(([y, z, colour]) => box(s * 0.082, y, z, 0.004, 0.08, 0.09, colour));
  box(0, -0.02, 0, 0.022, 0.025, 0.16, 0x4a3226);
  return kit.done();
}

export function paperPlane() {
  const kit = new Kit();
  const v: Vec[] = [
    [0, 0, -0.62],
    [-0.4, 0.05, 0.42],
    [-0.045, 0.03, 0.42],
    [0, -0.16, 0.4],
    [0.045, 0.03, 0.42],
    [0.4, 0.05, 0.42],
  ];
  for (const [a, b, c] of [
    [0, 1, 2],
    [0, 2, 3],
    [0, 3, 4],
    [0, 4, 5],
  ])
    kit.face([v[a], v[b], v[c]], 0xfbfbf7, 40);
  return kit.done();
}

/** The red of his scarf: deep, so that the eye goes to the places and not to him. */
const RED = [150, 27, 30, 0];
const reds = (count: number, shade: (point: number) => number = () => 1) =>
  new Uint8Array(count * 4).map((_, i) => RED[i % 4] * shade(i >> 2));
/** The squares of a sheet, row by row. */
function sheet(rows: number, columns: number) {
  const index: number[] = [];
  for (let i = 0; i < rows; i += 1)
    for (let j = 0; j < columns; j += 1) {
      const a = i * (columns + 1) + j;
      index.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1);
    }
  return index;
}

/** The red scarf where it goes round his neck. Rebuilt every frame. */
export function scarf() {
  const loop = 40;
  const count = (loop + 1) * 9;
  const position = new Float32Array(count * 3);
  const geometry = solid(position, reds(count), sheet(loop, 8));
  return {
    geometry,
    /** `up` and `front` are the way the neck stands; `size` is 1 for a grown man. */
    wind(neck: T.Vector3, up: T.Vector3, front: T.Vector3, size: number) {
      let k = 0;
      const side = new T.Vector3().crossVectors(up, front);
      const at = new T.Vector3();
      for (let i = 0; i <= loop; i += 1) {
        const a = (i / loop) * Math.PI * 2;
        for (let j = 0; j <= 8; j += 1) {
          const b = (j / 8) * Math.PI * 2;
          const thick = 0.027 + 0.004 * Math.sin(a * 5 + b * 2) + 0.004 * Math.cos(a);
          const r = 0.068 + thick * Math.cos(b);
          at.copy(neck)
            .addScaledVector(side, Math.sin(a) * r * size)
            .addScaledVector(front, (Math.cos(a) * r * 1.1 + 0.008) * size)
            .addScaledVector(up, (thick * 1.7 * Math.sin(b) + 0.03 - 0.022 * Math.cos(a)) * size)
            .toArray(position, k);
          k += 3;
        }
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

type Flat = [z: number, y: number];
/** What a cloth laid over these points touches, from his back to his chest; it spans the hollows. */
function laidOver(points: Flat[]): Flat[] {
  const chain: Flat[] = [];
  for (const p of points.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    for (;;) {
      const [a, b] = [chain.at(-2), chain.at(-1)];
      if (!a || !b || (b[0] - a[0]) * (p[1] - a[1]) < (b[1] - a[1]) * (p[0] - a[0])) break;
      chain.pop();
    }
    chain.push(p);
  }
  return chain;
}
/** The point `far` along that line from its highest one: less than 0 is down his back. */
function alongCloth(chain: Flat[], far: number): Flat {
  const way = far < 0 ? -1 : 1;
  let i = chain.reduce((top, p, k) => (p[1] > chain[top][1] ? k : top), 0);
  let left = Math.abs(far);
  for (; chain[i + way]; i += way) {
    const [a, b] = [chain[i], chain[i + way]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long >= left) return [mix(a[0], b[0], left / long), mix(a[1], b[1], left / long)];
    left -= long;
  }
  // Past his shoulder blade, and past his chest, it hangs.
  return [chain[i][0], chain[i][1] - left];
}

/** What the scarf lies on, and how far down it goes; all of it in shares of his height. */
const TORSO = ['Hips', 'Spine', 'Spine1', 'Spine2', 'LeftShoulder'];
const CLOTH = { rows: 48, columns: 8, back: 0.26, front: 0.22, middle: 0.054, wide: 0.06 };

/**
 * The ends of the scarf: over his left shoulder, one down his back and one down his chest. The cloth
 * is laid on the body at both of its ages and hangs on the same bones, so it goes where he goes.
 */
export function drape({ geometry: body, head }: Person) {
  const { rows, columns, back, front, middle, wide } = CLOTH;
  const [joint, weight] = [body.attributes.joint, body.attributes.weight];
  const index = (body.index as T.BufferAttribute).array;
  const under = new Set(TORSO.map((name) => head.names.indexOf(name)));
  const isUnder = Array.from({ length: joint.count }, (_, i) => {
    let share = 0;
    for (let c = 0; c < 4; c += 1)
      if (under.has(joint.getComponent(i, c))) share += weight.getComponent(i, c);
    return share > 0.6;
  });
  // Only the edges and points it can lie on, picked once: a slow computer waits for this.
  const edges: number[] = [];
  for (let f = 0; f < index.length; f += 3)
    for (let c = 0; c < 3; c += 1) {
      const [i, k] = [index[f + c], index[f + ((c + 1) % 3)]];
      if (isUnder[i] && isUnder[k]) edges.push(i, k);
    }
  const lain = isUnder.flatMap((yes, i) => (yes ? [i] : []));
  const spots = lain.flatMap((i) =>
    [0, 1, 2].map((c) => body.attributes.position.getComponent(i, c)),
  );
  const count = (rows + 1) * (columns + 1);
  const rests = ['position', 'position2'].map((name, age) => {
    const from = body.attributes[name];
    const tall = head.shapes[age].height;
    const laid = new Float32Array(count * 3);
    for (let j = 0; j <= columns; j += 1) {
      const u = j / columns - 0.5;
      const x = (middle + u * wide) * tall;
      const chain = laidOver(cut(from, edges, x, 0.66 * tall));
      // It lies on his coat with a little air under its middle, and in soft folds.
      const lift = (0.006 + 0.004 * Math.cos(u * Math.PI) + 0.0016 * Math.sin(u * 19)) * tall;
      for (let i = 0; i <= rows; i += 1) {
        const far = mix(-back, front, i / rows) * tall;
        const [z, y] = alongCloth(chain, far);
        const [z0, y0] = alongCloth(chain, far - 0.012 * tall);
        const [z1, y1] = alongCloth(chain, far + 0.012 * tall);
        const long = Math.hypot(z1 - z0, y1 - y0);
        const k = 3 * (i * (columns + 1) + j);
        laid[k] = x;
        laid[k + 1] = y + ((z1 - z0) / long) * lift;
        laid[k + 2] = z - ((y1 - y0) / long) * lift;
      }
    }
    return laid;
  });
  // Darker in the folds, and two woven bands near either end.
  const shade = (point: number) => {
    const j = point % (columns + 1);
    const far = mix(-back, front, (point - j) / (columns + 1) / rows);
    const left = (far < 0 ? back + far : front - far) * 100;
    const band = (left > 2.2 && left < 3.6) || (left > 4.8 && left < 5.6);
    return (band ? 0.62 : 1) * (0.84 + 0.16 * Math.sin((j / columns) * 9.5 + 1.6));
  };
  const geometry = solid(rests[0].slice(), reds(count, shade), sheet(rows, columns));
  const later = new T.BufferAttribute(rests[1].slice(), 3);
  geometry.setAttribute('position2', later);
  geometry.setAttribute('tint2', geometry.attributes.tint);
  // Every point hangs on the bones of the point of the body that is nearest to it.
  const [joints, weights] = [new Uint8Array(count * 4), new Float32Array(count * 4)];
  for (let k = 0; k < count; k += 1) {
    const [x, y, z] = rests[0].subarray(3 * k);
    let nearest = 0;
    let least = Infinity;
    for (let s = 0; s < lain.length; s += 1) {
      const [dx, dy, dz] = [spots[3 * s] - x, spots[3 * s + 1] - y, spots[3 * s + 2] - z];
      const far = dx * dx + dy * dy + dz * dz;
      if (far < least) {
        nearest = lain[s];
        least = far;
      }
    }
    for (let c = 0; c < 4; c += 1) {
      joints[4 * k + c] = joint.getComponent(nearest, c);
      weights[4 * k + c] = weight.getComponent(nearest, c);
    }
  }
  geometry.setAttribute('joint', new T.BufferAttribute(joints, 4));
  geometry.setAttribute('weight', new T.BufferAttribute(weights, 4));
  return {
    geometry,
    /** The free ends lift off him a little and fall back; more so while he walks. */
    sway(time: number, go: number) {
      rests.forEach((rest, age) => {
        const attribute = age ? later : (geometry.attributes.position as T.BufferAttribute);
        const tall = head.shapes[age].height;
        for (let i = 0; i <= rows; i += 1) {
          const far = mix(-1, front / back, i / rows);
          const loose = Math.max(0, Math.abs(far) - 0.35) ** 2 * (0.012 + 0.02 * go) * tall;
          const beat = time * (1.3 + 1.6 * go) + far * 2.4;
          for (let j = 0; j <= columns; j += 1) {
            const k = i * (columns + 1) + j;
            const off = loose * (1 + Math.sin(beat + j * 0.25));
            attribute.setX(k, rest[3 * k] + loose * 0.5 * Math.sin(beat * 0.7));
            attribute.setZ(k, rest[3 * k + 2] + Math.sign(far) * off);
          }
        }
        attribute.needsUpdate = true;
      });
    },
  };
}

/** Where the edges of a body, given as pairs of points, cross the plane at `x`, from `low` upwards. */
function cut(
  from: T.BufferAttribute | T.InterleavedBufferAttribute,
  edges: number[],
  x: number,
  low: number,
): Flat[] {
  const points: Flat[] = [];
  for (let e = 0; e < edges.length; e += 2) {
    const [i, k] = [edges[e], edges[e + 1]];
    const [a, b] = [from.getX(i) - x, from.getX(k) - x];
    if (a * b > 0 || a === b) continue;
    const t = a / (a - b);
    const y = mix(from.getY(i), from.getY(k), t);
    if (y > low) points.push([mix(from.getZ(i), from.getZ(k), t), y]);
  }
  return points;
}

/** Points scattered evenly over a surface, each one the seat of a brushstroke. */
export function sow(geometry: T.BufferGeometry, wanted: number, seed = 5) {
  const roll = random(seed);
  const position = geometry.attributes.position;
  const later = geometry.attributes.position2 as T.BufferAttribute | undefined;
  const index = geometry.index as T.BufferAttribute;
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new T.Vector3());
  const corner = (f: number) => {
    a.fromBufferAttribute(position, index.getX(f));
    b.fromBufferAttribute(position, index.getX(f + 1)).sub(a);
    c.fromBufferAttribute(position, index.getX(f + 2)).sub(a);
    return n.crossVectors(b, c).length() / 2;
  };
  let area = 0;
  for (let f = 0; f < index.count; f += 3) area += corner(f);
  const seat: number[] = [];
  const facing: number[] = [];
  const from: number[] = [];
  const seat2: number[] = [];
  let owed = 0;
  for (let f = 0; f < index.count; f += 3) {
    const part = corner(f);
    if (part <= 0) continue;
    n.normalize();
    for (owed += (part / area) * wanted; owed >= 1; owed -= 1) {
      let u = roll();
      let v = roll();
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      seat.push(a.x + b.x * u + c.x * v, a.y + b.y * u + c.y * v, a.z + b.z * u + c.z * v);
      facing.push(n.x, n.y, n.z, roll() * 2 - 1);
      from.push(index.getX(f));
      if (later)
        for (let axis = 0; axis < 3; axis += 1) {
          const [p, q, r] = [0, 1, 2].map((k) => later.getComponent(index.getX(f + k), axis));
          seat2.push(p + (q - p) * u + (r - p) * v);
        }
    }
  }
  return { seat, seat2, facing, from, density: seat.length / 3 / area };
}

/** Strokes for the hill: many beside the path, fewer the further out. */
export function sowHill(near: boolean, wanted: number) {
  const roll = random(near ? 21 : 22);
  const seat: number[] = [];
  const facing: number[] = [];
  const n = new T.Vector3();
  while (seat.length < wanted * 3) {
    const z = near ? mix(START + 12, -8, roll()) : mix(70, -330, roll() ** 1.25);
    const side =
      (roll() < 0.5 ? -1 : 1) * (near ? 1.9 + 13 * roll() ** 1.6 : 12 + 190 * roll() ** 1.2);
    const x = (near ? pathX(z) : 0) + (near || z > -20 ? side : (roll() - 0.5) * 420);
    n.set(
      ground(x - 0.5, z) - ground(x + 0.5, z),
      1,
      ground(x, z - 0.5) - ground(x, z + 0.5),
    ).normalize();
    seat.push(x, ground(x, z), z);
    facing.push(n.x, n.y, n.z, roll() * 2 - 1);
  }
  return { seat, facing, density: near ? wanted / 1900 : wanted / 95000 };
}

export function sowSky(wanted: number) {
  const roll = random(31);
  const seat: number[] = [];
  const facing: number[] = [];
  for (let i = 0; i < wanted; i += 1) {
    const y = -0.12 + 1.1 * roll();
    const a = roll() * Math.PI * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    seat.push(r * Math.cos(a), y, r * Math.sin(a));
    facing.push(0, 1, 0, roll() * 2 - 1);
  }
  return { seat, facing, density: 1 };
}
