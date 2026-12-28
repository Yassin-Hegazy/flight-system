import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import {
  alongPath,
  balloonAt,
  ease,
  mix,
  momentAt,
  narrowness,
  pathX,
  pathY,
  type Place,
  placeAt,
  placesFor,
  standAt,
} from '../components/walk/climb';

// Where the places of the walk stand, measured on their real shapes through the walk's own camera.

type Point = [x: number, y: number];

/** The outermost points of every model: enough to draw its outline from any side. */
function readModels(): Record<string, Vector3[]> {
  const file = gunzipSync(readFileSync(join(__dirname, '../public/walk/places.bin')));
  const start = 4 + file.readUInt32LE(0);
  const { places } = JSON.parse(file.toString('utf8', 4, start)) as {
    places: Record<string, { scale: number; pos: [at: number, size: number] }>;
  };
  const sides = Array.from({ length: 160 }, (_, i) => {
    const y = 1 - (2 * i + 1) / 160;
    return new Vector3(Math.cos(i * 2.4), 0, Math.sin(i * 2.4))
      .multiplyScalar(Math.sqrt(1 - y * y))
      .setY(y);
  });
  return Object.fromEntries(
    Object.entries(places).map(([name, { scale, pos }]) => {
      const points = Array.from({ length: pos[1] / 3 }, (_, i) => {
        const read = (axis: number) => file.readInt16LE(start + pos[0] + 2 * (3 * i + axis));
        return new Vector3(read(0), read(1), read(2)).multiplyScalar(scale / 32767);
      });
      const furthest = (side: Vector3) =>
        points.reduce((best, point) => (point.dot(side) > best.dot(side) ? point : best));
      return [name, [...new Set(sides.map(furthest))]];
    }),
  );
}

/**
 * The camera as `setCamera` in stage.ts places it. `aloft` runs from 1, above the
 * clouds, to 0, down on the hill.
 */
function cameraAt(story: number, aspect: number, aloft: number) {
  const { climbed } = momentAt(story);
  const here = alongPath(climbed).at;
  const { eye, aim, view } = standAt(story, here, aspect);
  const wide = mix(view, 52, aloft) + narrowness(aspect) * 12;
  const camera = new PerspectiveCamera(wide, aspect, 0.1, 2000);
  camera.position.set(...eye);
  const look = new Vector3(...aim)
    .sub(camera.position)
    .normalize()
    .lerp(new Vector3(0, -0.045, -1), ease(aloft, 0, 0.8));
  camera.position.y += 47 * aloft;
  camera.position.z += 84 * aloft ** 1.15;
  camera.lookAt(look.add(camera.position));
  camera.updateMatrixWorld();
  return {
    climbed,
    here,
    view: camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse),
  };
}

/** The outline of some points, counter-clockwise. */
function outline(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const chain: Point[] = [];
    for (const p of list) {
      for (let [a, b] = chain.slice(-2); b; [a, b] = chain.slice(-2)) {
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        chain.pop();
      }
      chain.push(p);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

function onScreen(
  place: Place,
  model: Vector3[],
  camera: ReturnType<typeof cameraAt>,
  wide: number,
) {
  const { at, scale, yaw, tip, facing } = placeAt(place, camera.climbed, camera.here);
  const turn = new Quaternion()
    .setFromAxisAngle(new Vector3(Math.cos(facing), 0, Math.sin(facing)), tip)
    .multiply(new Quaternion().setFromEuler(new Euler(0, yaw, 0)));
  const stands = new Matrix4().compose(new Vector3(...at), turn, new Vector3(scale, scale, scale));
  return outline(
    model.map((point) => {
      const seen = point.clone().applyMatrix4(stands).applyMatrix4(camera.view);
      return [(seen.x / 2) * wide, seen.y / 2];
    }),
  );
}

/** How far apart two outlines are, in screen heights; less than 0 when they touch. */
function gap(a: Point[], b: Point[]) {
  const beyond = (p: Point[], q: Point[]) =>
    p.map((from, i) => {
      const to = p[(i + 1) % p.length];
      const [x, y] = [to[1] - from[1], from[0] - to[0]];
      const long = Math.hypot(x, y);
      return Math.min(...q.map((o) => ((o[0] - from[0]) * x + (o[1] - from[1]) * y) / long));
    });
  return Math.max(...beyond(a, b), ...beyond(b, a));
}

const models = readModels();
/** Down through the clouds, before the story starts. */
const FALLING = [...Array(10).keys()].map((i) => ({ story: 0, aloft: 1 - ease(i / 10) }));
/** The climb, and the end. Between these the camera goes round to his face, with the places behind it. */
const CLIMB = [...Array(77).keys()].map((i) => i / 100);
const WALKING = [...CLIMB, 0.95, 1].map((story) => ({ story, aloft: 0 }));

/** How high on the screen the path ahead reaches, in screen heights: what is lower is behind the hill. */
const crest = ({ here, view }: ReturnType<typeof cameraAt>) =>
  Math.max(
    ...[...Array(60).keys()]
      .map((i) => here[2] - 1 - i / 2)
      .filter((z) => z > 0)
      .map((z) => new Vector3(pathX(z), pathY(z), z).applyMatrix4(view).y / 2),
  );

/** The pairs that touch on a screen of this shape, and when. */
function touching(wide: number, moments: { story: number; aloft: number }[]) {
  const { places } = placesFor(wide);
  const pairs = new Set<string>();
  for (const { story, aloft } of moments) {
    const camera = cameraAt(story, wide, aloft);
    const seen = places.map((place) => onScreen(place, models[place.name], camera, wide));
    seen.forEach((one, i) =>
      seen.slice(0, i).forEach((other, j) => {
        if (gap(one, other) < -0.002)
          pairs.add(
            `${places[j].name} and ${places[i].name} at ${story} of the story, ${aloft.toFixed(2)} aloft`,
          );
      }),
    );
  }
  return [...pairs];
}

for (const wide of [1.6, 1.92])
  test(`US-FS-01-T38 no place of the walk touches or covers another, at any moment (${wide})`, () => {
    const late = [0.89, 0.92].map((story) => ({ story, aloft: 0 }));
    expect(touching(wide, [...FALLING, ...WALKING, ...late])).toEqual([]);
  });

// Phones of today with and without the bars of the browser, and a short old one.
for (const wide of [0.462, 0.5, 0.5625]) {
  test(`US-FS-01-T39 nor on a phone (${wide})`, () => {
    expect(touching(wide, [...FALLING, ...WALKING])).toEqual([]);
  });

  test(`US-FS-01-T40 a phone shows all twelve places whole, in the sky and at the end (${wide})`, () => {
    const cut = [];
    for (const story of [0.06, 0.2, 0.3, 0.4, 0.5, 0.55, 1]) {
      const camera = cameraAt(story, wide, 0);
      const behind = crest(camera);
      for (const place of placesFor(wide).places) {
        const points = onScreen(place, models[place.name], camera, wide);
        const beyond = Math.max(
          ...points.map(([x, y]) => Math.max(Math.abs(x) - wide / 2, y - 0.5, behind - y)),
        );
        if (beyond > 0.002) cut.push(`${place.name} at ${story}`);
      }
    }
    expect(cut).toEqual([]);
  });
}

/** How far the wind carries a balloon to either side, and up and down, and the size of the largest. */
const [ASIDE, UP, LARGE] = [3, 0.8, 1.4];

for (const wide of [0.453, 0.5, 0.5625])
  test(`US-FS-01-T43 no balloon hangs on John's hat on a phone, wherever the wind takes it (${wide})`, () => {
    const met: string[] = [];
    // From when the balloons can be seen: the rest of the climb, and the view from the top.
    for (const story of [...CLIMB.filter((at) => at > 0.33), 0.92, 0.95, 1]) {
      const camera = cameraAt(story, wide, 0);
      const seen = (points: Vector3[]) =>
        outline(
          points.map((point) => {
            const { x, y } = point.clone().applyMatrix4(camera.view);
            return [(x / 2) * wide, y / 2];
          }),
        );
      const corners = (x: number, y: number[]) =>
        [-x, x].flatMap((right) => y.map((up) => new Vector3(right, up, 0)));
      const john = seen(
        corners(0.42, [0, 1.95]).map((corner) => corner.add(new Vector3(...camera.here))),
      );
      placesFor(wide).balloons.forEach((way, i) => {
        const at = balloonAt(way, camera.climbed, 0);
        const balloon = models.balloon3.flatMap((point) =>
          corners(ASIDE, [-UP, UP]).map((wind) =>
            wind.add(new Vector3(...at)).addScaledVector(point, LARGE),
          ),
        );
        if (gap(john, seen(balloon)) < 0.015) met.push(`balloon ${i + 1} at ${story}`);
      });
    }
    expect(met).toEqual([]);
  });
