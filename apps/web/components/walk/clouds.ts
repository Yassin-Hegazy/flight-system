// The dream at the start: a sea of clouds made of nothing but brushstrokes. Each stroke sits on a
// round puff, is lit by which way it faces, and can be swept off.
import { random } from './world';
import { FROM, mix, pathX, pathY } from './climb';

/** Where the sea lies: its height, and how far along the path it reaches. */
export const SEA = 36;

/** The sea was laid out for a path that began at 43: it keeps its place over wherever he starts. */
const OVER_HIM = [pathX(FROM) - pathX(43), pathY(FROM) - pathY(43), FROM - 43];

/** How far to a side the wind carries the sea, in metres, before it turns, and how fast. */
const REACH = 4;
const WIND = 0.12;

/**
 * Where the wind has the sea after so many seconds: slowly out and back. It must turn, because a
 * page can stay open for hours, and a wind that never turns blows the whole sea off the screen.
 */
export const drift = (seconds: number) => REACH * Math.sin((seconds * WIND) / REACH);

/** How many of everything: less on a phone. */
const FULL = { strokes: 84, floor: 150, below: 24, towers: 54, spread: 1 };
const LIGHT = { strokes: 38, floor: 90, below: 14, towers: 34, spread: 1.6 };

export function clouds(light: boolean) {
  const many = light ? LIGHT : FULL;
  const roll = random(77);
  const between = (a: number, b: number) => mix(a, b, roll());
  type Dab = { z: number; heart: number[]; out: number[]; make: number[] };
  const dabs: Dab[] = [];
  const puff = (x: number, y: number, z: number, r: number, count: number, order: number) => {
    for (let i = 0; i < count; i += 1) {
      const up = between(-0.35, 1);
      const a = roll() * Math.PI * 2;
      const flat = Math.sqrt(1 - up * up);
      // The first strokes of a puff are broad and dark, the last small and bright.
      const late = i / count;
      const wide = mix(0.6, 0.13, late ** 0.6) * between(0.8, 1.2);
      dabs.push({
        z: z + order + late * r * 0.5,
        heart: [x + OVER_HIM[0], y + OVER_HIM[1], z + OVER_HIM[2]],
        out: [flat * Math.cos(a), up, flat * Math.sin(a), r],
        make: [roll(), late, wide * between(2.6, 4.4), wide],
      });
    }
  };
  const cloud = (x: number, y: number, z: number, size: number) => {
    const n = 5 + Math.floor(roll() * 4);
    for (let i = 0; i < n; i += 1) {
      const side = (i / (n - 1) - 0.5) * 2;
      const r = size * between(0.42, 0.62) * (1 - 0.45 * side * side);
      puff(
        x + side * size * 1.35,
        y + r * 0.35 + between(-0.1, 0.35) * size * (1 - side * side),
        z + between(-0.4, 0.4) * size,
        r,
        many.strokes,
        0,
      );
    }
  };
  // The floor of the sea, then the clouds that stand in it, larger to the sides like a valley.
  for (let i = 0; i < many.floor; i += 1) {
    const z = between(-190, 138);
    puff(between(-1, 1) * (60 + (140 - z) * 0.75), SEA - 7, z, between(9, 15), 14, -8);
  }
  // No hole right under us.
  for (let i = 0; i < 26; i += 1)
    puff(between(-34, 34), SEA - 8, between(84, 136), between(8, 12), many.below, -6);
  for (let i = 0; i < many.towers; i += 1) {
    const z = mix(118, -170, (i / 54) ** 1.1 * many.spread);
    const side = i % 2 ? 1 : -1;
    const open = 7 + (118 - z) * 0.07;
    const x = side * (open + (30 + (118 - z) * 0.55) * roll() ** 1.4);
    cloud(x, SEA + between(-3, 3) + Math.min(9, Math.abs(x) * 0.13), z, between(6, 12));
  }
  for (const [x, y, z, size] of [
    [-19, 52, 96, 6],
    [23, 55, 88, 7],
    [3, 34, 100, 9],
    [-9, 33, 112, 7],
    [12, 33, 116, 7],
  ])
    cloud(x, y, z, size);
  dabs.sort((a, b) => a.z - b.z);
  const flat = (key: 'heart' | 'out' | 'make') => new Float32Array(dabs.flatMap((d) => d[key]));
  return { heart: flat('heart'), out: flat('out'), make: flat('make'), count: dabs.length };
}
