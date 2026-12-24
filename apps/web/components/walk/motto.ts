// The end of the story, in the sky: a brush that writes the words by hand, and a small plane that
// flies round them until somebody takes hold of it. motto.json holds the middle line of every
// stroke in the order a hand makes it, traced from Damion (SIL Open Font License, The Damion
// Project Authors).
import * as T from 'three';
import { clamp, ease, mix, type Vec } from './climb';
import { Kit } from './world';

interface Word {
  /** All in shares of the size of the letters. */
  wide: number;
  /** x, y and half the width of the brush, over and over. */
  strokes: number[][];
}
interface Stroke {
  word: number;
  points: { x: number; y: number; r: number; along: number }[];
  long: number;
  /** When it is begun and finished: 0 to 1 of the writing. */
  from: number;
  to: number;
}

export const WORDS = ['Aeron', 'makes', 'dreams', 'come', 'true.'];
const DEEP = 0.1;
const FACE = [255, 246, 226, 205];
const SIDE = [178, 32, 34, 4];
/** The brush is this much broader than the letters it was traced from. */
const BOLD = 1.16;
/** The brush crosses from one stroke to the next this much faster than it writes. */
const HOP = 2.4;
/** The shape of a stroke from its left edge to its right: how far across, how far towards us. */
const ACROSS: [across: number, out: number, face: boolean][] = [
  [-1, -DEEP, false],
  [-1, 0, false],
  [-1, 0, true],
  [-0.6, 0.012, true],
  [0, 0.016, true],
  [0.6, 0.012, true],
  [1, 0, true],
  [1, 0, false],
  [1, -DEEP, false],
];

function strokesOf(words: Word[]): Stroke[] {
  let clock = 0;
  let last: { x: number; y: number } | null = null;
  const all = words.flatMap(({ strokes }, word) =>
    strokes.map((flat): Stroke => {
      let long = 0;
      const points = Array.from({ length: flat.length / 3 }, (_, i) => {
        const [x, y, thin] = flat.slice(i * 3, i * 3 + 3);
        const r = thin * BOLD;
        if (i) long += Math.hypot(x - flat[i * 3 - 3], y - flat[i * 3 - 2]);
        return { x, y, r, along: long };
      });
      const hop = last ? Math.min(1.4, Math.hypot(points[0].x - last.x, points[0].y - last.y)) : 0;
      const from = clock + (hop + (hop > 0.05 ? 0.12 : 0)) / HOP;
      clock = from + long;
      last = points[points.length - 1];
      return { word, points, long, from, to: clock };
    }),
  );
  return all.map((stroke) => ({ ...stroke, from: stroke.from / clock, to: stroke.to / clock }));
}

/** One word as raised paint: cream in front, red down the sides. Its middle is at 0. */
function paintWord(strokes: Stroke[], word: number, wide: number) {
  const position: number[] = [];
  const tint: number[] = [];
  const mark: number[] = [];
  const heading: number[] = [];
  const index: number[] = [];
  strokes.forEach((stroke, order) => {
    if (stroke.word !== word) return;
    const { points, long, from, to } = stroke;
    const n = ACROSS.length;
    points.forEach((point, i) => {
      const before = points[Math.max(0, i - 1)];
      const after = points[Math.min(points.length - 1, i + 1)];
      const size = Math.hypot(after.x - before.x, after.y - before.y) || 1;
      const [dx, dy] = [(after.x - before.x) / size, (after.y - before.y) / size];
      const when = mix(from, to, point.along / long);
      for (const [across, out, face] of ACROSS) {
        // Later strokes lie on earlier ones.
        position.push(
          point.x - wide / 2 - dy * across * point.r,
          point.y + dx * across * point.r,
          out + order * 0.0009,
        );
        tint.push(...(face ? FACE : SIDE));
        mark.push(when, across, point.along + order * 3, Math.min(point.along, long - point.along));
        heading.push(dx, dy, when);
      }
      if (!i) return;
      const row = position.length / 3 - n;
      for (let k = 0; k < n - 1; k += 1) {
        const a = row + k;
        index.push(a, a + 1, a - n, a + 1, a - n + 1, a - n);
      }
    });
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('tint', new T.BufferAttribute(new Uint8Array(tint), 4, true));
  g.setAttribute('mark', new T.Float32BufferAttribute(mark, 4));
  g.setAttribute('heading', new T.Float32BufferAttribute(heading, 3));
  g.setIndex(new T.Uint32BufferAttribute(index, 1));
  return g;
}

export async function loadWords() {
  const answer = await fetch('/walk/motto.json');
  if (!answer.ok) throw new Error(`motto.json: ${answer.status}`);
  const all = (await answer.json()) as Record<string, Word>;
  const words = WORDS.map((word) => all[word]);
  const strokes = strokesOf(words);
  return {
    words: words.map(({ wide }, i) => ({ wide, geometry: paintWord(strokes, i, wide) })),
    /** Where the tip of the brush is after a share of the writing, and whether it touches. */
    tip(written: number, places: Vec[], into: T.Vector3): boolean {
      const spot = ({ word }: Stroke, { x, y }: { x: number; y: number }, up: number) =>
        new T.Vector3(places[word][0] + x - words[word].wide / 2, places[word][1] + y, up);
      const next = strokes.findIndex(({ to }) => written <= to);
      if (next < 0) {
        const end = strokes[strokes.length - 1];
        into.copy(spot(end, end.points[end.points.length - 1], 0.04));
        return false;
      }
      const stroke = strokes[next];
      const { points, from, to, long } = stroke;
      if (written < from) {
        const previous = strokes[next - 1];
        if (!previous) {
          into.copy(spot(stroke, points[0], 0.04));
          return false;
        }
        const t = (written - previous.to) / (from - previous.to);
        into
          .copy(spot(previous, previous.points[previous.points.length - 1], 0.04))
          .lerp(spot(stroke, points[0], 0.04), ease(t));
        into.z += 0.16 * Math.sin(Math.PI * t);
        return false;
      }
      const along = ((written - from) / (to - from)) * long;
      const i = Math.max(
        1,
        points.findIndex((point) => point.along >= along),
      );
      const [a, b] = [points[i - 1], points[i]];
      const t = (along - a.along) / (b.along - a.along || 1);
      into.copy(spot(stroke, { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) }, 0.04));
      return true;
    },
  };
}

const GAP = 0.16;
const LINE = 0.84;
/** Where each word stands: three lines on a wide screen, five on a tall one. */
export function setWords(wides: number[], tall: boolean) {
  const lines = tall ? [[0], [1], [2], [3], [4]] : [[0], [1, 2], [3, 4]];
  const at: Vec[] = [];
  let widest = 0;
  lines.forEach((line, row) => {
    const long = line.reduce((sum, i) => sum + wides[i], GAP * (line.length - 1));
    widest = Math.max(widest, long);
    let x = -long / 2;
    for (const i of line) {
      at[i] = [x + wides[i] / 2, ((lines.length - 1) / 2 - row) * LINE - 0.24, 0];
      x += wides[i] + GAP;
    }
  });
  return { at, wide: widest, high: lines.length * LINE };
}

/** How far the look up at the sky has come. */
export const lookUp = (ending: number) => ease(ending, 0.02, 0.6);

/** The painter's brush, its tip at 0 and its handle going up; as long as two letters are high. */
export function paintbrush() {
  const kit = new Kit();
  const part = (profile: [number, number][], colour: number, glow = 0) =>
    kit.turned([0, 0, 0], profile, 12, colour, glow);
  part(
    [
      [0, 0],
      [0.035, 0.03],
      [0.07, 0.12],
    ],
    0xfff2dc,
    150,
  );
  part(
    [
      [0.07, 0.12],
      [0.092, 0.24],
      [0.082, 0.36],
    ],
    0x6a4530,
  );
  part(
    [
      [0.084, 0.36],
      [0.088, 0.4],
      [0.08, 0.44],
      [0.074, 0.6],
      [0.08, 0.62],
    ],
    0xe2b765,
    20,
  );
  part(
    [
      [0.066, 0.62],
      [0.09, 0.8],
      [0.084, 1.02],
      [0.05, 1.5],
      [0.032, 1.92],
    ],
    0xd8281f,
    12,
  );
  part(
    [
      [0.032, 1.92],
      [0.034, 2.0],
      [0.02, 2.08],
      [0, 2.1],
    ],
    0xfff2dc,
  );
  return kit.done();
}

// Round the words, in shares of half their width and half their height, and ems towards us: over
// the top, down through the middle in front of the letters, under them, and home behind them.
const ROUND: Vec[] = [
  [-1.16, 0.75, 0.5],
  [-0.55, 1.12, 0.35],
  [0.1, 1.02, 0.3],
  [0.75, 1.1, 0.1],
  [1.2, 0.6, 0.3],
  [0.85, 0.16, 0.75],
  [0.1, 0.26, 0.8],
  [-0.65, 0.1, 0.75],
  [-1.2, -0.4, 0.5],
  [-0.7, -0.98, 0.4],
  [0.1, -0.92, 0.45],
  [0.85, -1.02, 0.2],
  [1.25, -0.4, -0.6],
  [0.6, 0.35, -1.3],
  [-0.5, 0.45, -1.3],
];
/** Seconds for one round, and for how many of them the trail lasts. */
const LAP = 19;
const LASTS = 4.6;
const TRAIL = 90;
/** Seconds it takes to find its way back when it is let go. */
const HOME = 2.6;

export function flight() {
  const points = ROUND.map(() => new T.Vector3());
  const curve = new T.CatmullRomCurve3(points, true, 'centripetal');
  const position = new Float32Array((TRAIL + 1) * 6);
  const trail = new T.BufferGeometry();
  trail.setAttribute('position', new T.BufferAttribute(position, 3));
  trail.setAttribute(
    'tint',
    new T.BufferAttribute(
      new Uint8Array((TRAIL + 1) * 8).map((_, i) => [255, 252, 244, 255][i % 4]),
      4,
      true,
    ),
  );
  trail.setIndex(
    Array.from({ length: TRAIL }, (_, i) => 2 * i).flatMap((a) => [
      a,
      a + 1,
      a + 2,
      a + 1,
      a + 3,
      a + 2,
    ]),
  );
  const past = Array.from({ length: TRAIL + 1 }, () => new T.Vector3());
  let owed = 0;
  let fresh = true;
  /** Seconds since it was let go. */
  let loose = HOME;
  const now = new T.Vector3();
  const from = new T.Vector3();
  const speed = new T.Vector3();
  const [ahead, side, above] = [new T.Vector3(1, 0, 0), new T.Vector3(), new T.Vector3()];
  const goal = new T.Vector3();
  const goalWay = new T.Quaternion();
  const turn = new T.Matrix4();

  /** Its nose along the way it goes, leaning into the turn, its back a little towards us. */
  const lean = (way: T.Quaternion, bend: T.Vector3) => {
    above.set(bend.x * 1.4, 1 + bend.y * 1.2, 0.42 + bend.z);
    side.crossVectors(ahead, above).normalize();
    above.crossVectors(side, ahead);
    way.setFromRotationMatrix(turn.makeBasis(ahead, above, side));
  };
  const leave = (step: number) => {
    owed += (step / LASTS) * TRAIL;
    for (; owed >= 1; owed -= 1) {
      past.unshift(past.pop() as T.Vector3);
      past[1].copy(now);
    }
    past[0].copy(now);
  };
  const ribbon = (bold: number) => {
    past.forEach((point, i) => {
      // Flat towards us whichever way it was drawn.
      side.copy(past[Math.max(0, i - 2)]).sub(past[Math.min(TRAIL, i + 2)]);
      const half = (0.036 * bold * (1 - (i / TRAIL) ** 1.6)) / (Math.hypot(side.x, side.y) || 1);
      for (const edge of [1, -1]) {
        const k = i * 6 + (edge > 0 ? 0 : 3);
        position[k] = point.x - edge * half * side.y;
        position[k + 1] = point.y + edge * half * side.x;
        position[k + 2] = point.z;
      }
    });
    trail.attributes.position.needsUpdate = true;
  };
  return {
    trail,
    lay(wide: number, high: number) {
      ROUND.forEach(([x, y, z], i) => points[i].set((x * wide) / 2, (y * high) / 2, z));
      curve.updateArcLengths();
      fresh = true;
    },
    /**
     * Moves the plane: along its round, or to `held` while somebody holds it. Answers in `at` and
     * `way` where it is among the words and how it leans.
     */
    fly(
      seconds: number,
      step: number,
      held: T.Vector3 | null,
      bold: number,
      at: T.Vector3,
      way: T.Quaternion,
    ) {
      const u = (seconds / LAP + 0.13) % 1;
      curve.getPointAt(u, goal);
      if (held) loose = 0;
      else loose += step;
      const back = ease(loose, 0, HOME);
      const was = at.copy(now);
      if (held) from.copy(now.lerp(held, 1 - Math.exp(-step * 13)));
      else {
        // Let go, it glides on the way it was thrown and then turns home.
        speed.multiplyScalar(Math.exp(-step * 1.6));
        from.addScaledVector(speed, step);
        now.copy(from).lerp(goal, back);
      }
      const jump = fresh || step > 1;
      if (jump) {
        now.copy(goal);
        past.forEach((point, i) =>
          curve.getPointAt((((u - (i / TRAIL) * (LASTS / LAP)) % 1) + 1) % 1, point),
        );
        fresh = false;
        owed = 0;
      }
      if (held && step > 0)
        speed.lerp(goal.copy(now).sub(was).divideScalar(step), 1 - Math.exp(-step * 12));
      if (!jump) leave(step);
      ribbon(bold);
      const settled = back >= 1;
      if (settled) {
        curve.getTangentAt(u, ahead);
        curve.getTangentAt((u + 0.03) % 1, goal).sub(ahead);
        lean(way, goal);
        goalWay.copy(way);
      } else {
        // In the hand it points where it is pulled.
        goal.copy(now).sub(was);
        const fast = goal.length() / Math.max(step, 1e-3);
        if (fast > 0.15) {
          goal.normalize();
          side.copy(goal).sub(ahead);
          ahead.lerp(goal, 1 - Math.exp(-step * 7)).normalize();
          lean(way, side.multiplyScalar(0.5));
        } else lean(way, side.set(0, 0, 0));
        goalWay.slerp(way, 1 - Math.exp(-step * 10));
      }
      way.copy(goalWay);
      at.copy(now);
    },
  };
}

/** How the brush comes in from the right before the first letter, and goes when it is done. */
export const brushAway = (written: number, waited: number) =>
  written >= 1 ? ease(waited, 0, 0.9) : 1 - ease(clamp(written / 0.012));
