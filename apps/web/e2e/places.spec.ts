import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import {
  alongPath,
  ease,
  mix,
  momentAt,
  type Place,
  placeAt,
  PLACES,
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
 * The camera on a wide screen, as `setCamera` in stage.ts places it. `aloft` runs from 1, above the
 * clouds, to 0, down on the hill.
 */
function cameraAt(story: number, aspect: number, aloft: number) {
  const { climbed, eye, aim, view } = momentAt(story);
  const here = alongPath(climbed).at;
  const camera = new PerspectiveCamera(mix(view, 52, aloft), aspect, 0.1, 2000);
  camera.position.set(here[0] + eye[0], here[1] + eye[1], here[2] + eye[2]);
  const look = new Vector3(here[0] + aim[0], here[1] + aim[1], here[2] - aim[2])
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

test('US-FS-01-T38 no place of the walk touches or covers another, at any moment', () => {
  const models = readModels();
  const touching = new Set<string>();
  const moments = [
    // Down through the clouds, before the story starts.
    ...[...Array(10).keys()].map((i) => ({ story: 0, aloft: 1 - ease(i / 10) })),
    // Between these the camera goes round to his face, with the places behind it.
    ...[...Array(77).keys()]
      .map((i) => i / 100)
      .concat(0.89, 0.92, 0.95, 1)
      .map((story) => ({ story, aloft: 0 })),
  ];
  for (const wide of [1.6, 1.92])
    for (const { story, aloft } of moments) {
      const camera = cameraAt(story, wide, aloft);
      const seen = PLACES.map((place) => onScreen(place, models[place.name], camera, wide));
      seen.forEach((one, i) =>
        seen.slice(0, i).forEach((other, j) => {
          if (gap(one, other) < -0.002)
            touching.add(
              `${PLACES[j].name} and ${PLACES[i].name} at ${story} of the story, ${aloft.toFixed(2)} aloft`,
            );
        }),
      );
    }
  expect([...touching]).toEqual([]);
});
