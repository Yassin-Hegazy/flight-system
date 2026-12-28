// The story as numbers: where the path runs, and for any point of the scroll how far he has climbed,
// how old he is, what hour it is, how much of each place is painted, and where the camera stands.

import type { Style } from './gait';

export type Vec = [number, number, number];

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (value: number, from = 0, to = 1) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** The top of the hill, in metres, and where along z the path starts and ends. */
export const TOP = 25;
export const START = 64;
/** Where on it the boy is when we find him: from here to the top is a walk, not a hike. */
export const FROM = 23;
export const END = -1.7;
/** From here on the path is level: the lookout. */
const LEVEL = 4.5;

export const pathX = (z: number) => 3.4 * Math.sin(z * 0.075) * ease(z, 0, 26);
export function pathY(z: number): number {
  const t = clamp((START - z) / (START - LEVEL));
  return TOP * mix(t, t * t * (3 - 2 * t), 0.55);
}

/** The height of the ground anywhere: one long hill with a plain below it. */
export function ground(x: number, z: number): number {
  const off = Math.max(0, Math.abs(x - pathX(clamp(z, -4, START))) - 3.4);
  const ridge = pathY(z) * (1 - ease(off, 0, 44)) * ease(z, -21, -4.6);
  const roll =
    Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.083) + Math.sin(x * 0.047 - z * 0.06) * 1.4;
  return ridge + roll * 0.55 * ease(off, 0, 16) - 0.08;
}

/** Points along the path, a fixed distance apart, so steps can be counted in metres. */
const TABLE = (() => {
  const points: { z: number; s: number }[] = [];
  let s = 0;
  for (let i = 0; i <= 600; i += 1) {
    const z = mix(FROM, END, i / 600);
    if (i) {
      const last = points[i - 1].z;
      s += Math.hypot(z - last, pathX(z) - pathX(last), pathY(z) - pathY(last));
    }
    points.push({ z, s });
  }
  return points;
})();
export const LENGTH = TABLE[TABLE.length - 1].s;

export function alongPath(share: number): { at: Vec; yaw: number; metres: number } {
  const index = clamp(share) * 600;
  const low = Math.floor(index);
  const high = Math.min(600, low + 1);
  const z = mix(TABLE[low].z, TABLE[high].z, index - low);
  const metres = mix(TABLE[low].s, TABLE[high].s, index - low);
  return {
    at: [pathX(z), pathY(z), z],
    yaw: Math.atan2(pathX(z - 0.5) - pathX(z + 0.5), 1),
    metres,
  };
}

export interface Place {
  name: string;
  /** Where it stands below the hill: degrees to the right of the lookout, and metres away. */
  angle: number;
  away: number;
  scale: number;
  yaw: number;
  /** Metres to bury its base, where the model brings its own ground. */
  sink?: number;
  /** Where the boy sees it in the sky: degrees right, degrees up, and its size there. */
  dream: Vec;
  /** The share of the climb at which it starts to take on colour. */
  from: number;
  /** They come down in the order they were painted in, unless one would pass in front of another. */
  lands?: number;
}

/**
 * Worked out so that no place touches or covers another: not from above the clouds, not in the sky,
 * not on the way down, and not at the end. e2e/places.spec.ts measures that; run it after moving one.
 */
const PLACES: Place[] = [
  {
    name: 'torii',
    angle: -2.3,
    away: 117,
    scale: 1.38,
    yaw: 0.5,
    dream: [31.6, 26.2, 1.42],
    from: 0.2,
    lands: 0,
  },
  {
    name: 'eiffel',
    angle: 28.7,
    away: 262,
    scale: 2.6,
    yaw: 0.5,
    dream: [34.7, 9.7, 1.61],
    from: 0.08,
  },
  {
    name: 'colosseum',
    angle: -16.1,
    away: 92,
    scale: 1.02,
    yaw: 0.4,
    dream: [-13.9, 10.8, 1.64],
    from: 0.14,
  },
  {
    name: 'pyramids',
    angle: 23.1,
    away: 96,
    scale: 0.67,
    yaw: 0.4,
    dream: [9.7, 10.1, 0.99],
    from: 0.26,
    lands: -0.5,
  },
  {
    name: 'taj',
    angle: -17.8,
    away: 237,
    scale: 2.08,
    yaw: 0.1,
    dream: [-19.3, 26.6, 1.27],
    from: 0.32,
  },
  {
    name: 'greatwall',
    angle: -30.7,
    away: 138,
    scale: 0.87,
    yaw: 0.3,
    sink: 1.1,
    dream: [-30, 8.9, 0.78],
    from: 0.38,
  },
  {
    name: 'liberty',
    angle: -6.9,
    away: 262,
    scale: 3.44,
    yaw: 0.2,
    dream: [-8, 21.4, 1.33],
    from: 0.43,
  },
  {
    name: 'bigben',
    angle: -28,
    away: 264,
    scale: 2.57,
    yaw: 0.4,
    dream: [-29, 16.3, 1.25],
    from: 0.48,
  },
  {
    name: 'pisa',
    angle: -38.3,
    away: 255,
    scale: 3.15,
    yaw: 0.2,
    dream: [-36.9, 21.8, 1.21],
    from: 0.53,
  },
  {
    name: 'opera',
    angle: 7.1,
    away: 120,
    scale: 1.2,
    yaw: -0.2,
    dream: [7.2, 18.3, 1.03],
    from: 0.57,
  },
  {
    name: 'goldengate',
    angle: 13.6,
    away: 205,
    scale: 1.33,
    yaw: 0.04,
    dream: [12.9, 28.4, 0.8],
    from: 0.61,
  },
  {
    name: 'burj',
    angle: 0,
    away: 251,
    scale: 1.9,
    yaw: 0,
    dream: [-1.4, 19.5, 0.99],
    from: 0.65,
  },
];

/** The same places on a screen that stands, like a phone: over each other instead of side by side. */
const UPRIGHT: Record<string, Pick<Place, 'angle' | 'away' | 'scale' | 'dream'>> = {
  torii: { angle: 7.3, away: 139, scale: 0.95, dream: [7.6, 12.9, 1.73] },
  eiffel: { angle: 10.4, away: 105, scale: 0.49, dream: [13.8, 12.9, 0.89] },
  colosseum: { angle: -4.6, away: 89, scale: 0.67, dream: [4.2, 23.3, 1.01] },
  pyramids: { angle: 8.3, away: 88, scale: 0.3, dream: [-9.5, 13, 0.57] },
  taj: { angle: -12.2, away: 93, scale: 0.42, dream: [-13.3, 18.7, 0.74] },
  greatwall: { angle: -10.3, away: 134, scale: 0.44, dream: [-13.3, 25.1, 0.27] },
  liberty: { angle: -0.5, away: 127, scale: 0.64, dream: [10.6, 20.6, 0.69] },
  bigben: { angle: 9.6, away: 246, scale: 2.03, dream: [16.5, 24.7, 0.73] },
  pisa: { angle: -13.6, away: 195, scale: 2.94, dream: [-7.5, 23.4, 1.59] },
  opera: { angle: -1.1, away: 279, scale: 1.88, dream: [6.3, 29, 1.44] },
  goldengate: { angle: -4.7, away: 171, scale: 0.28, dream: [-5.3, 16.5, 0.27] },
  burj: { angle: -8.3, away: 268, scale: 1.7, dream: [-3.2, 22.1, 0.73] },
};

export interface Layout {
  places: Place[];
  /** Groups of palm trees: degrees to the right of the lookout, metres away, and size. */
  palms: Vec[];
  /**
   * Three places for each balloon, all in free air: while the places hang in the sky, when those
   * have landed, and out of the way of the words at the end.
   */
  balloons: number[][];
}
const LYING: Layout = {
  places: PLACES,
  palms: [
    [-1.7, 68, 0.77],
    [9, 70, 0.65],
    [28.5, 135, 0.8],
    [34.5, 105, 1.3],
  ],
  balloons: [
    [-40, 30, -62, -34, 36, -84, -57, 30, -84],
    [32, 46, -62, 23, 30, -62, 28, 29, -62],
    [-13, 32, -110, 8, 36, -84, 8, 25, -84],
  ],
};
const STANDING: Layout = {
  places: PLACES.map((place) => ({ ...place, ...UPRIGHT[place.name] })),
  // There is room for one group between the places; the others stand outside the picture.
  palms: [
    [3, 108, 0.5],
    [30, 90, 0.5],
    [28.5, 135, 0.8],
    [34.5, 105, 1.3],
  ],
  balloons: [
    [-40, 30, -62, -34, 36, -84, -57, 30, -84],
    [32, 46, -62, 32, 46, -62, 32, 46, -62],
    // In from the right, high over John: straight ahead of him it would sit on his hat.
    [38, 40, -84, 17, 53, -110, 8, 25, -84],
  ],
};
/** Where everything stands on a screen of this shape. */
export const placesFor = (aspect: number) => (aspect < 0.9 ? STANDING : LYING);

/**
 * Where a place is, how big, and how much of it is painted. In the sky it keeps its distance from
 * him, like the stars; it is painted there, and near the top the dream comes down to earth.
 */
export function placeAt(place: Place, climbed: number, here: Vec) {
  const { lands = place.from } = place;
  const settle = ease(climbed, 0.72 + lands * 0.12, 0.88 + lands * 0.14);
  const [right, up, size] = place.dream;
  const a = (right * Math.PI) / 180;
  const b = (place.angle * Math.PI) / 180;
  const far = 128;
  const sky: Vec = [
    here[0] + Math.sin(a) * far,
    Math.tan((up * Math.PI) / 180) * far + here[1] + 1,
    here[2] + 4 - Math.cos(a) * far,
  ];
  const x = Math.sin(b) * place.away;
  const z = -Math.cos(b) * place.away;
  return {
    at: [
      mix(sky[0], x, settle),
      mix(sky[1], ground(x, z) - (place.sink ?? 0), settle),
      mix(sky[2], z, settle),
    ] as Vec,
    scale: mix(size, place.scale, settle),
    yaw: place.yaw - mix(a, b, settle),
    tip: ((up + 3) * Math.PI * (1 - settle)) / 180,
    facing: mix(a, b, settle),
    paint: clamp((climbed - place.from) / 0.16),
    aloft: 1 - settle,
  };
}

/** Where a balloon is: up from the first of its places as he climbs, and off to the last as he looks up. */
export function balloonAt(way: number[], climbed: number, leave: number): Vec {
  const rise = ease(climbed, 0.72, 1);
  return [0, 1, 2].map((k) => mix(mix(way[k], way[k + 3], rise), way[k + 6], leave)) as Vec;
}

/** The same person in two bodies: the second is the first at its oldest, with a coat and a hat. */
export const BODIES = ['young', 'grown'];

const BOY: Style = {
  stride: 0.76,
  arms: 1.2,
  bounce: 1.25,
  stoop: 0,
  roll: 1,
  cane: 0,
  carries: 0,
};
const YOUNG: Style = { ...BOY, arms: 1, bounce: 1 };
const MAN: Style = { ...YOUNG, carries: 1 };
const OLD: Style = {
  stride: 0.56,
  arms: 0.6,
  bounce: 0.6,
  stoop: 6,
  roll: 0.6,
  cane: 1,
  carries: 0,
};

function blendStyle(a: Style, b: Style, t: number): Style {
  const keys = Object.keys(a) as (keyof Style)[];
  return Object.fromEntries(keys.map((key) => [key, mix(a[key], b[key], t)])) as unknown as Style;
}

/** He grows with every step: how old each body is, how much of the coat is on, how he walks. */
export function ageAt(climbed: number) {
  const grown = blendStyle(
    blendStyle(BOY, YOUNG, ease(climbed, 0.1, 0.5)),
    MAN,
    ease(climbed, 0.55, 0.62),
  );
  const child = clamp((climbed - 0.02) / 0.53);
  return {
    // Mostly even, so that no part of the climb goes by without a change.
    ages: [mix(child, ease(child), 0.3), ease(climbed, 0.62, 0.99)],
    coat: ease(climbed, 0.55, 0.61),
    cane: ease(climbed, 0.8, 0.85),
    style: blendStyle(grown, OLD, ease(climbed, 0.68, 0.96)),
  };
}

interface Key {
  at: number;
  /** The eye, from the walker: right, up, behind. */
  eye: Vec;
  /** What it looks at, from the walker: right, up, ahead. */
  aim: Vec;
  view: number;
}

// Degrees of view are for a wide screen; tall screens open up to keep him in the picture.
// For the whole of the walk the camera keeps one place behind him, as in the author's portfolio:
// what changes is him, and the world, never the angle.
const BEHIND = { eye: [-1, 1.05, 4.7] as Vec, aim: [-0.95, 2.95, 5] as Vec, view: 55 };
const KEYS: Key[] = [
  { at: 0, ...BEHIND },
  { at: 0.77, ...BEHIND },
  // Only once he stands still: round to his face, and back behind him to see what he sees.
  { at: 0.815, eye: [1.9, 1.5, 1.9], aim: [-0.3, 1.5, 0.6], view: 44 },
  { at: 0.85, eye: [0.85, 1.42, -1.5], aim: [0.2, 1.45, 0], view: 33 },
  { at: 0.885, eye: [1.75, 1.62, 0.9], aim: [-0.95, 1.36, 1.35], view: 42 },
  { at: 0.935, eye: [0.7, 2.3, 3.6], aim: [-1.1, 0.7, 7], view: 46 },
  { at: 1, eye: [-0.55, 2.4, 3.9], aim: [-1.25, 0.35, 7], view: 50 },
];

function between(pick: (key: Key) => number, scroll: number): number {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].at <= scroll) i += 1;
  // Where the camera turns back, or has been still, it leaves gently and never overshoots.
  const slope = (k: number) => {
    const [before, now, after] = [KEYS[k - 1], KEYS[k], KEYS[k + 1]];
    const came = (pick(now) - pick(before)) / (now.at - before.at);
    const goes = (pick(after) - pick(now)) / (after.at - now.at);
    return came * goes <= 0 ? 0 : (2 * came * goes) / (came + goes);
  };
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const w = b.at - a.at;
  const t = clamp((scroll - a.at) / w);
  const inner = (k: number) => (k === 0 || k === KEYS.length - 1 ? 0 : slope(k));
  return (
    (2 * t ** 3 - 3 * t ** 2 + 1) * pick(a) +
    (t ** 3 - 2 * t ** 2 + t) * w * inner(i) +
    (-2 * t ** 3 + 3 * t ** 2) * pick(b) +
    (t ** 3 - t ** 2) * w * inner(i + 1)
  );
}

/** The share of the story he spends walking. */
const WALK = 0.74;

/** From 0 on a screen that lies to 1 on one that stands. */
export const narrowness = (aspect: number) => clamp(1.5 - aspect);

/**
 * Where the camera stands at a moment of the story, and the point it looks at. `here` is where he
 * is. A screen that stands sees less to the sides, so there it ends higher and further back: the
 * whole valley lies before him like a map.
 */
export function standAt(scroll: number, here: Vec, aspect: number) {
  const { eye, aim, view } = momentAt(scroll);
  const narrow = narrowness(aspect);
  const wide = mix(1, 0.45, narrow);
  // Beside him or in front of him, a tall screen needs more room, not less.
  const beside = (1 - ease(eye[2], 1, 2.7)) * narrow;
  const last = narrow * ease(scroll, 0.885, 1);
  return {
    eye: [
      here[0] + eye[0] * mix(wide, 1.35, beside),
      here[1] + eye[1] + 2.6 * last,
      here[2] + eye[2] * mix(1, eye[2] < 0 ? 1.45 : 1.18, narrow) + 7.8 * last,
    ] as Vec,
    aim: [
      here[0] + aim[0] * wide,
      here[1] + aim[1] - narrow * 0.55 * ease(aim[2], 0, 3) + 0.5 * last,
      here[2] - aim[2] * mix(1, 0.35, beside),
    ] as Vec,
    view,
  };
}

/** Everything about one moment of the scroll. */
export function momentAt(scroll: number) {
  const climbed = clamp((scroll - 0.02) / WALK);
  const vec = (part: 'eye' | 'aim') =>
    [0, 1, 2].map((axis) => between((key) => key[part][axis], scroll)) as Vec;
  const day = ease(scroll, 0.27, 0.45);
  const dusk = ease(scroll, 0.62, 0.82);
  return {
    climbed,
    eye: vec('eye'),
    aim: vec('aim'),
    view: between((key) => key.view, scroll),
    /** Night, day, sunset: always one in all. */
    hours: [1 - day, day * (1 - dusk), dusk] as Vec,
    /** The places are settled well before he reaches the top. */
    dream: climbed,
  };
}

/**
 * The first part of the scroll is the fall through the clouds; the story starts as he comes into
 * sight. The last part is the look up at the words in the sky.
 */
const FALL = 0.1;
export const ENDING = 0.17;
const STORY = 1 - ENDING - FALL * 0.9;
export const fallen = (whole: number) => clamp(whole / FALL);
export const storyAt = (whole: number) => clamp((whole - FALL * 0.9) / STORY);
export const endingAt = (whole: number) => clamp((whole - 1 + ENDING) / (ENDING * 0.86));

/** Which of the five still pictures tells this part: it changes shortly before the headline does. */
export function pictureAt(whole: number): number {
  if (endingAt(whole) > 0.5) return 4;
  const story = storyAt(whole);
  if (story > 0.42) return story > 0.88 ? 3 : 2;
  return fallen(whole) > 0.7 ? 1 : 0;
}

/** The headline on show, or -1 while the picture has the screen to itself. */
export function captionAt(whole: number): number {
  const fall = fallen(whole);
  if (fall < 0.45) return 0;
  const story = storyAt(whole);
  if (fall > 0.97 && story < 0.12) return 1;
  if (story > 0.46 && story < 0.62) return 2;
  const end = endingAt(whole);
  if (end > 0.62) return 4;
  return story > 0.93 && end < 0.12 ? 3 : -1;
}
