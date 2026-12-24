// How he walks. The body moves as a real walk does: public/walk/walk.json holds the turns of the
// hips, spine, head and arms of Walk_Loop and Idle_Loop from the Universal Animation Library by
// Quaternius (CC0), taken from public/traveler.glb in the author's own repository
// cinematic-3d-portfolio-experience at 3641ff8. The legs are not played back: a foot is locked to
// the ground from the moment it lands until it lifts, and the knees follow, so nothing can slide.
// He moves in three parts, as he does there (src/character/controller.ts and feet.ts): he leans into
// a start, walks as far as the ground says, and stops one foot at a time.
import { Matrix4, Quaternion, Vector3 } from 'three';

export interface Skeleton {
  names: string[];
  parents: number[];
  /** The turn each bone always has (curled fingers). */
  turns: number[][];
  /** The same body at two ages: its joints, and how far the shoe reaches back and forward. */
  shapes: { height: number; heel: number; toe: number; joints: number[][] }[];
}
interface Frames {
  root: number[];
  turns: Record<string, number[]>;
}
export interface Motion extends Frames {
  frames: number;
  bones: string[];
  stand: Frames;
}

/** What makes a boy walk unlike an old man. */
export interface Style {
  /** Two steps at an easy pace, as a share of his height. */
  stride: number;
  /** How much of the arm swing and of the rise and fall he makes: 1 is the walk as recorded. */
  arms: number;
  bounce: number;
  /** Degrees the back stoops. */
  stoop: number;
  /** 1 rolls from heel to toe; less shuffles. */
  roll: number;
  /** 0 to 1: leaning on a cane with the left hand, carrying something in the right. */
  cane: number;
  carries: number;
}

export interface Step {
  /** Metres along the ground since the last frame; less than 0 is backwards. */
  moved: number;
  /** Metres a second, evened out. */
  speed: number;
  /** Seconds since the last frame, and since the start. */
  step: number;
  seconds: number;
  style: Style;
  /** The height of the ground ahead (or behind), from where he is. */
  ground: (ahead: number) => number;
}

const RAD = Math.PI / 180;
/** The share of a stride a foot is on the ground, and where in it the hip passes over. */
const DOWN = 0.56;
const OVER = 0.205;
/** He sets off when the ground moves faster than this, in metres a second, and stops below that. */
const START = 0.21;
const STOP = 0.16;
/** Seconds: how long one foot takes to come to rest, and how long the other waits for it. */
const SETTLE = 0.22;
const WAIT = 0.19;
/** Degrees his back gives as he sets off and as he stops, evenly spaced over so many seconds. */
const SET_OFF = { over: 0.46, pitch: [0, 3.2, 4, 1, 0] };
const HALT = { over: 0.62, pitch: [0, 1.65, 0.45, -0.62, 0] };
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function along(points: number[], t: number) {
  const at = clamp(t) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(at));
  return mix(points[i], points[i + 1], at - i);
}
const wrap = (p: number) => ((p % 1) + 1) % 1;

/** A smooth line through points that never overshoots them, round and round. */
function cycle(points: [number, number][]) {
  const n = points.length;
  const at = (i: number): [number, number] => {
    const [x, y] = points[((i % n) + n) % n];
    return [x + Math.floor(i / n), y];
  };
  const slope = (i: number) => {
    const [[a, p], [b, q], [c, r]] = [at(i - 1), at(i), at(i + 1)];
    const before = (q - p) / (b - a);
    const after = (r - q) / (c - b);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  return (value: number) => {
    const x = wrap(value);
    let i = 0;
    while (i < n - 1 && points[i + 1][0] <= x) i += 1;
    const [[a, p], [b, q]] = [at(i), at(i + 1)];
    const w = b - a;
    const t = (x - a) / w;
    return (
      (2 * t ** 3 - 3 * t ** 2 + 1) * p +
      (t ** 3 - 2 * t ** 2 + t) * w * slope(i) +
      (-2 * t ** 3 + 3 * t ** 2) * q +
      (t ** 3 - t ** 2) * w * slope(i + 1)
    );
  };
}
/** Degrees the toes point up, from one heel strike to the next. */
const PITCH = cycle([
  [0, 12],
  [0.085, 0],
  [0.22, 0],
  [0.32, -2.5],
  [0.48, -21],
  [0.57, -34],
  [0.67, -46],
  [0.78, -36],
  [0.9, -6],
  [0.96, 10],
]);

/** Something that is set down, stays where it is, and is picked up again: a foot, or the cane. */
class Plant {
  /** Where it stands, in metres along the path. */
  lock = 0;
  down = true;
  /** Where in the stride it was picked up, and whether that was at the front (walking backwards). */
  private since = DOWN;
  private front = false;

  constructor(
    readonly offset: number,
    readonly home: number,
  ) {}

  /** Moves on to the next place in the stride. `at` is where the body is. */
  move(after: number, back: boolean, at: number, stride: number, over: number) {
    const lifted = after >= DOWN;
    if (this.down && lifted) this.lift(after, back);
    else if (!this.down && !lifted) {
      const front = after < DOWN / 2;
      if (front !== this.front) this.lock = at + this.rest(stride) + stride * (over - after);
      this.down = true;
    }
  }

  lift(since: number, front = false) {
    this.down = false;
    this.since = since;
    this.front = front;
  }

  /** Standing still, the feet are a little apart. */
  private rest(stride: number) {
    return this.home * (1 - clamp(stride / 0.5));
  }

  /** Where it is, from the body; and how far through the air. */
  where(p: number, at: number, stride: number, over: number) {
    if (this.down) return { z: this.lock - at, u: 0, far: 0 };
    const low = this.front ? DOWN : Math.min(this.since, 0.92);
    const top = this.front ? this.since : 1;
    const u = clamp((p - low) / (top - low));
    const back = this.front ? this.rest(stride) + stride * (over - p) : this.lock - at;
    const ahead = this.front ? this.lock - at : this.rest(stride) + stride * (over + 1 - p);
    return { z: mix(back, ahead, ease(u)), u, far: Math.abs(ahead - back) };
  }

  /** How much of the usual roll of the foot applies: none just after a start from standing. */
  roll(p: number) {
    if (this.down || this.since < DOWN + 0.03 || this.since > 0.99) return 1;
    return ease(Math.abs(p - this.since) / 0.15);
  }
}

type Side = 'Left' | 'Right';
interface Foot {
  y: number;
  z: number;
  angle: number;
  toes: number;
}
/** One foot on its way to standing: where it was, and how long it still waits. */
interface Settling {
  from: Foot;
  /** `from.z` in metres along the path. */
  at: number;
  wait: number;
}
const SIDES: Side[] = ['Left', 'Right'];
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const basis = (along: Vector3, side: Vector3, into: Matrix4) => {
  const x = side.clone().addScaledVector(along, -side.dot(along)).normalize();
  return into.makeBasis(x, along, x.clone().cross(along));
};
const turn = (x: number, y = 0, z = 0) =>
  new Quaternion()
    .setFromAxisAngle(Z, z * RAD)
    .multiply(new Quaternion().setFromAxisAngle(Y, y * RAD))
    .multiply(new Quaternion().setFromAxisAngle(X, x * RAD));

export class Walker {
  /** Three rows for each bone, as the shader reads them. */
  readonly rows: Float32Array<ArrayBuffer>;
  /** The cane's handle and tip, in metres from where he stands. */
  readonly grip = new Vector3();
  readonly tip = new Vector3();
  /** 0 standing, 1 walking; and where in the stride he is (0 is the left heel coming down). */
  go = 0;
  phase = OVER + 0.5;
  /** Seconds since he began to stop, or -1 while he walks. */
  rest = 9;
  private at = 0;
  private stride = 0;
  private settling: Record<Side, Settling> | null = null;
  /** The last pose of the feet, and what is left of the difference when the plan for them changed. */
  private feet: Record<Side, Foot> | null = null;
  private carry: Record<Side, Foot> | null = null;
  /** Seconds since he last set off or stopped. */
  private since = 9;
  private sink = 0;
  private sinking = 0;
  /** Which way he last walked. */
  private way = 1;
  private over = OVER;
  private readonly plants = {
    Left: new Plant(0, 0.05),
    Right: new Plant(0.5, -0.05),
    Cane: new Plant(0.5, 0.1),
  };
  private readonly world: Matrix4[];
  private readonly joints: Vector3[];
  private readonly index: Record<string, number>;
  private readonly order: number[] = [];
  private readonly turns: Quaternion[];
  private height = 1.8;
  private heel = 0;
  private toe = 0;

  constructor(
    private readonly skeleton: Skeleton,
    private readonly motion: Motion,
  ) {
    const { names, parents, turns } = skeleton;
    this.rows = new Float32Array(names.length * 12);
    this.world = names.map(() => new Matrix4());
    this.joints = names.map(() => new Vector3());
    this.turns = turns.map(([x, y, z, w]) => new Quaternion(x, y, z, w));
    this.index = Object.fromEntries(names.map((name, i) => [name, i]));
    const visit = (i: number) => {
      if (this.order.includes(i)) return;
      if (parents[i] >= 0) visit(parents[i]);
      this.order.push(i);
    };
    names.forEach((_, i) => visit(i));
    this.grow(0);
  }

  /** Between the younger body (0) and the older (1). */
  grow(age: number) {
    const [a, b] = this.skeleton.shapes;
    this.height = mix(a.height, b.height, age);
    this.heel = mix(a.heel, b.heel, age);
    this.toe = mix(a.toe, b.toe, age);
    this.joints.forEach((joint, i) =>
      joint.fromArray(a.joints[i].map((value, k) => mix(value, b.joints[i][k], age))),
    );
  }

  /** Carries on from where another body of the same person was. */
  follow(other: Walker) {
    this.go = other.go;
    this.phase = other.phase;
    this.at = other.at;
    this.stride = other.stride;
    this.rest = other.rest;
    this.settling = other.settling;
    this.feet = other.feet;
    this.carry = other.carry;
    this.since = other.since;
    this.sink = other.sink;
    this.sinking = other.sinking;
    this.way = other.way;
    this.over = other.over;
    for (const key of ['Left', 'Right', 'Cane'] as const)
      Object.assign(this.plants[key], other.plants[key]);
  }

  /** His height now, in metres. */
  get tall() {
    return this.height;
  }

  joint(name: string) {
    return this.joints[this.index[name]];
  }

  /** Where a point of the body at rest is now, given the bone it hangs on. */
  place(bone: string, point: Vector3, into: Vector3) {
    return into.copy(point).applyMatrix4(this.world[this.index[bone]]);
  }

  /** Counts the steps, and decides whether he starts, walks or stops. */
  private advance({ moved, speed, step, style, ground }: Step) {
    this.at += moved;
    this.since += step;
    const rate = Math.abs(moved) / Math.max(step, 1e-4);
    // Carried further than a step can go, or without the time for one: he simply stands there.
    if (Math.abs(moved) > 1.2 || step > 1) return this.stand();
    if (this.rest >= 0) this.pause(rate, step, moved);
    else if (Math.abs(speed) < 0.31 && rate < STOP) this.halt();
    this.liven(speed, step);
    if (this.rest >= 0) return;
    if (Math.abs(speed) > 0.05) this.way = Math.sign(speed);
    const full = this.lengthOf(Math.abs(speed), style, ground);
    this.stride += (full - this.stride) * (1 - Math.exp(-step * 10));
    const by = clamp(moved / Math.max(this.stride, full * 0.6), -0.3, 0.3);
    this.phase = wrap(this.phase + by);
    for (const plant of Object.values(this.plants))
      plant.move(wrap(this.phase + plant.offset), by < 0, this.at, this.stride, this.over);
  }

  /** From standing to walking and back: how much of the recorded walk shows. */
  private liven(speed: number, step: number) {
    const walks = this.rest < 0;
    const goal = walks ? ease((Math.abs(speed) - 0.035) / 0.3) : 0;
    this.go += (goal - this.go) * (1 - Math.exp(-step * (walks ? 15 : 11)));
  }

  /** Two steps, in metres: longer as he hurries, shorter uphill, shorter still backwards. */
  private lengthOf(pace: number, style: Style, ground: Step['ground']) {
    const uphill = clamp((ground(0.3) - ground(-0.3)) / 0.6 / 0.4);
    this.over = OVER + 0.07 * uphill;
    const quick = 0.72 + 0.28 * Math.min(pace / 1.2, 1.4);
    return style.stride * this.height * quick * (1 - 0.24 * uphill) * (this.way < 0 ? 0.66 : 1);
  }

  /** The stop: the foot in the air comes down first, then the other is drawn up beside it. */
  private halt() {
    const { feet, plants, at } = this;
    if (!feet) return;
    const off = (side: Side) => Math.abs(feet[side].z - plants[side].home);
    const free = SIDES.find((side) => !plants[side].down);
    const first = free ?? (off('Left') > off('Right') ? 'Left' : 'Right');
    const one = (side: Side) => ({
      from: { ...feet[side] },
      at: feet[side].z + at,
      wait: side === first ? 0 : WAIT,
    });
    if (this.rest < 0) this.since = 0;
    this.settling = { Left: one('Left'), Right: one('Right') };
    this.rest = 0;
    this.changed();
  }

  /** While he stands: finishes the stop, and sets off again as soon as the ground moves. */
  private pause(rate: number, step: number, moved: number) {
    this.rest += step;
    const done = this.rest > WAIT + SETTLE;
    if (done && this.settling) {
      // The foot that came to rest first is the one that leaves first.
      this.phase = this.settling.Left.wait ? OVER : OVER + 0.5;
      this.settling = null;
      for (const plant of Object.values(this.plants)) plant.lock = this.at + plant.home;
    }
    if (rate > START) this.setOff(moved > 0);
    else if (done && Math.abs(this.plants.Left.lock - this.at - this.plants.Left.home) > 0.1)
      this.halt();
  }

  private setOff(forward: boolean) {
    this.rest = -1;
    this.since = 0;
    this.settling = null;
    this.way = forward ? 1 : -1;
    for (const side of SIDES) {
      const plant = this.plants[side];
      plant.down = true;
      if (this.feet) plant.lock = this.feet[side].z + this.at;
    }
    this.plants.Cane.down = true;
    this.changed();
  }

  /** Remembers where the feet were, so that no change of plan makes them jump. */
  private changed() {
    this.carry = this.feet;
    this.feet = null;
  }

  private stand() {
    this.rest = 9;
    this.since = 9;
    this.phase = OVER + 0.5;
    this.go = this.sink = this.sinking = 0;
    this.settling = this.carry = this.feet = null;
    for (const plant of Object.values(this.plants)) {
      plant.down = true;
      plant.lock = this.at + plant.home;
    }
  }

  /** Both feet for this moment, easing out of whatever they did before. */
  private bothFeet(step: Step): Record<Side, Foot> {
    const plan = (side: Side) => (this.rest < 0 ? this.foot(side, step) : this.still(side, step));
    const feet = { Left: plan('Left'), Right: plan('Right') };
    const keys = ['y', 'z', 'angle', 'toes'] as const;
    if (this.carry && !this.feet)
      for (const side of SIDES)
        for (const key of keys)
          this.carry[side] = {
            ...this.carry[side],
            [key]: this.carry[side][key] - feet[side][key],
          };
    if (this.carry) {
      const fade = Math.exp(-step.step * 16);
      for (const side of SIDES)
        for (const key of keys) {
          this.carry[side][key] *= fade;
          feet[side][key] += this.carry[side][key];
        }
    }
    this.feet = feet;
    return feet;
  }

  /** A foot that stands, or is on its way to. */
  private still(side: Side, { ground }: Step): Foot {
    const plant = this.plants[side];
    const ankle = this.joint(`${side}Foot`);
    const flat = (z: number): Foot => {
      const angle = Math.atan2(ground(z + 0.12) - ground(z - 0.04), 0.16);
      return { z, y: ground(z) + ankle.y * Math.cos(angle), angle, toes: 0 };
    };
    if (!this.settling) return flat(plant.lock - this.at);
    const { from, at, wait } = this.settling[side];
    const u = ease((this.rest - wait) / SETTLE);
    const start = at - this.at;
    const end = flat(plant.home);
    const arc = Math.min(0.03 * this.height, 0.22 * Math.abs(plant.home - start));
    return {
      z: mix(start, end.z, u),
      y: mix(from.y, end.y, u) + arc * Math.sin(Math.PI * u),
      angle: mix(from.angle, end.angle, u),
      toes: from.toes * (1 - u),
    };
  }

  /** The ankle of one foot and how the foot lies on the ground or in the air. */
  private foot(side: Side, { ground, style }: Step): Foot {
    const plant = this.plants[side];
    const p = wrap(this.phase + plant.offset);
    const ankle = this.joint(`${side}Foot`);
    const ball = this.joint(`${side}ToeBase`);
    const { z, u, far } = plant.where(p, this.at, this.stride, this.over);
    const amount = style.roll * plant.roll(p) * clamp(this.stride / (0.5 * this.height));
    const up = PITCH(p) * RAD * amount;
    // It lands on the edge of the heel and leaves by the joint of the toes.
    const [pivot, above] = up > 0 ? [this.heel, 0] : [ball.z, ball.y];
    const steep = Math.atan2(ground(z + 0.12) - ground(z - 0.04), 0.16);
    const [cos, sin] = [Math.cos(steep), Math.sin(steep)];
    const angle = up + steep;
    const [dy, dz] = [ankle.y - above, ankle.z - pivot];
    const base = z + pivot * cos - above * sin;
    const toes = Math.max(0, -up) * (plant.down ? 1 : 1 - ease(u * 2));
    const at = {
      z: base + dz * Math.cos(angle) - dy * Math.sin(angle),
      y: ground(z) + pivot * sin + above * cos + dy * Math.cos(angle) + dz * Math.sin(angle),
      angle,
      toes,
    };
    if (plant.down) return at;
    at.y += Math.min(0.055 * this.height, far * 0.11) * Math.sin(Math.PI * u) ** 1.3;
    // The tip of the shoe clears the ground, whatever the slope.
    const bent = angle + toes;
    const tipZ = at.z + (ball.z - ankle.z) * Math.cos(angle) + (this.toe - ball.z) * Math.cos(bent);
    const tipY =
      at.y +
      (ball.y - ankle.y) * Math.cos(angle) +
      (ball.z - ankle.z) * Math.sin(angle) -
      ball.y * Math.cos(bent) +
      (this.toe - ball.z) * Math.sin(bent);
    at.y += Math.max(0, ground(tipZ) + 0.012 * Math.sin(Math.PI * u) - tipY);
    return at;
  }

  /** The recorded walk at this point of the stride, part of the way from standing. */
  private recorded(name: string, amount: number, into: Quaternion) {
    const { frames, turns, stand } = this.motion;
    const f = this.phase * frames;
    const [i, j] = [Math.floor(f) % frames, (Math.floor(f) + 1) % frames];
    const walk = new Quaternion().fromArray(turns[name], i * 4);
    walk.slerp(new Quaternion().fromArray(turns[name], j * 4), f % 1);
    return into.fromArray(stand.turns[name]).slerp(walk, amount);
  }

  private root(axis: number, go: number) {
    const { frames, root, stand } = this.motion;
    const f = this.phase * frames;
    const i = Math.floor(f) % frames;
    const walk = mix(root[i * 3 + axis], root[((i + 1) % frames) * 3 + axis], f % 1);
    return mix(stand.root[axis], walk, go) * this.height;
  }

  pose(step: Step) {
    this.advance(step);
    const { turns, index } = this;
    const { style, seconds, ground } = step;
    const { go } = this;
    const feet = this.bothFeet(step);
    const { over, pitch } = this.rest < 0 ? SET_OFF : HALT;
    const give = along(pitch, this.since / over);
    const climb = Math.max(0, Math.atan2(ground(0.3) - ground(-0.3), 0.6) / RAD) * go;
    const breath = Math.sin(seconds * 1.6) * (1 - go);
    for (const name of this.motion.bones) {
      const arm = name.includes('Arm') || name.includes('Hand') || name.includes('Shoulder');
      const held = name.startsWith('Right') ? 1 - 0.7 * style.carries : 1;
      this.recorded(name, go * (arm ? style.arms * held : 1), turns[index[name]]);
    }
    const lean = (name: string, x: number) => turns[index[name]].premultiply(turn(x));
    const { stoop } = style;
    lean('Hips', climb * 0.14);
    lean('Spine', climb * 0.1 + stoop + breath * 0.3 + give * 0.54);
    lean('Spine1', stoop - breath * 0.5);
    lean('Spine2', stoop * 0.8 - breath * 0.4 + give * 0.46);
    lean('Neck', -climb * 0.12 - stoop * 1.05 - 3 - give * 0.62);
    // Eyes up: there is something to look at.
    lean('Head', -climb * 0.14 - stoop * 1.2 - 6);
    this.hang(this.rise(feet, style, step.step));
    for (const side of SIDES) this.leg(side, feet[side]);
    if (style.cane > 0.01) this.support(step);
    this.write();
  }

  /** Where the hips are: as recorded, but never higher than the legs on the ground can reach. */
  private rise(feet: Record<Side, Foot>, style: Style, step: number) {
    const hip = this.joint('LeftUpLeg');
    const long =
      this.joint('LeftLeg').distanceTo(hip) +
      this.joint('LeftFoot').distanceTo(this.joint('LeftLeg'));
    const low = this.motion.root[1] * this.height;
    const y = low * this.go + (this.root(1, this.go) - low * this.go) * style.bounce;
    let over = 0;
    for (const side of SIDES) {
      if (!this.plants[side].down) continue;
      // A foot about to leave the ground gives the hips up little by little.
      const p = wrap(this.phase + this.plants[side].offset);
      const holds = this.rest >= 0 || this.way < 0 ? 1 : 1 - ease((p - DOWN + 0.1) / 0.1) * 0.75;
      const flat = Math.sqrt(Math.max(0.04, (long * 0.992) ** 2 - (feet[side].z - hip.z) ** 2));
      over = Math.max(over, (hip.y + y - (feet[side].y + flat)) * holds);
    }
    // The body has weight: it gives and rises like something on a spring, never in jerks.
    const stiff = 17;
    const h = Math.min(step, 0.05);
    const gap = this.sink - over;
    const pull = (this.sinking + stiff * gap) * h;
    const fade = Math.exp(-stiff * h);
    this.sinking = (this.sinking - stiff * pull) * fade;
    this.sink = Math.max(0, over + (gap + pull) * fade);
    // Where nothing may move, he is there at once.
    if (step > 1) [this.sink, this.sinking] = [Math.max(0, over), 0];
    return new Vector3(this.root(0, this.go), y - this.sink, this.root(2, this.go));
  }

  /** The skeleton from the hips up, each bone carried by the one before it. */
  private hang(root: Vector3) {
    const { parents } = this.skeleton;
    for (const i of this.order) {
      const joint = this.joints[i];
      const m = this.world[i].makeRotationFromQuaternion(this.turns[i]);
      m.multiply(new Matrix4().makeTranslation(-joint.x, -joint.y, -joint.z));
      m.premultiply(new Matrix4().makeTranslation(joint.x, joint.y, joint.z));
      if (parents[i] >= 0) m.premultiply(this.world[parents[i]]);
      else m.premultiply(new Matrix4().makeTranslation(root.x, root.y, root.z));
    }
  }

  private write() {
    this.world.forEach(({ elements: e }, i) => {
      for (let row = 0; row < 3; row += 1)
        for (let column = 0; column < 4; column += 1)
          this.rows[i * 12 + row * 4 + column] = e[column * 4 + row];
    });
  }

  /** Two bones reaching from `top` to `end`, bending towards `pole`. */
  private reach(names: [string, string, string], top: Vector3, end: Vector3, pole: Vector3) {
    const [r0, r1, r2] = names.map((name) => this.joint(name));
    const [upper, lower] = [r1.clone().sub(r0), r2.clone().sub(r1)];
    const [a, b] = [upper.length(), lower.length()];
    const line = end.clone().sub(top);
    const far = clamp(line.length(), Math.abs(a - b) + 1e-3, (a + b) * 0.9995);
    line.normalize();
    const c = (a * a - b * b + far * far) / (2 * far);
    const out = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
    const bend = top
      .clone()
      .addScaledVector(line, c)
      .addScaledVector(out, Math.sqrt(Math.max(0, a * a - c * c)));
    const hinge = out.clone().cross(line).normalize();
    const flat = names[2].endsWith('Foot') ? X : upper.clone().cross(lower).normalize();
    this.aim(names[0], top, upper, bend.clone().sub(top), flat, hinge);
    this.aim(names[1], bend, lower, end.clone().sub(bend), flat, hinge);
    return top.clone().addScaledVector(line, far);
  }

  /** Points one bone, turning the hinge it had at rest into the hinge it has now. */
  private aim(
    name: string,
    at: Vector3,
    rest: Vector3,
    now: Vector3,
    flat: Vector3,
    hinge: Vector3,
  ) {
    const was = basis(rest.clone().normalize(), flat, new Matrix4());
    const is = basis(now.clone().normalize(), hinge, new Matrix4());
    const joint = this.joint(name);
    this.world[this.index[name]]
      .copy(is.multiply(was.transpose()))
      .multiply(new Matrix4().makeTranslation(-joint.x, -joint.y, -joint.z))
      .premultiply(new Matrix4().makeTranslation(at.x, at.y, at.z));
  }

  private leg(side: Side, foot: Foot) {
    const sign = side === 'Left' ? 1 : -1;
    const wide = 0.05 * this.height + 0.012 * this.height * (1 - this.go);
    const top = this.joint(`${side}UpLeg`).clone().applyMatrix4(this.world[this.index.Hips]);
    const out = 2.5 + 4 * (1 - this.go);
    const end = this.reach(
      [`${side}UpLeg`, `${side}Leg`, `${side}Foot`],
      top,
      new Vector3(sign * wide, foot.y, foot.z),
      new Vector3(sign * 0.07, 0, 1),
    );
    const put = (name: string, at: Vector3, how: Quaternion) => {
      const joint = this.joint(name);
      this.world[this.index[name]]
        .makeRotationFromQuaternion(how)
        .multiply(new Matrix4().makeTranslation(-joint.x, -joint.y, -joint.z))
        .premultiply(new Matrix4().makeTranslation(at.x, at.y, at.z));
    };
    const flat = turn(-foot.angle / RAD, sign * out);
    put(`${side}Foot`, end, flat);
    const knuckle = new Vector3();
    this.place(`${side}Foot`, this.joint(`${side}ToeBase`), knuckle);
    put(`${side}ToeBase`, knuckle, flat.multiply(turn(-foot.toes / RAD)));
  }

  /** The cane goes with the far leg: set down ahead of him, leant on, picked up again. */
  private support({ ground, style }: Step) {
    const { cane } = style;
    const p = wrap(this.phase + 0.5);
    const { z: under, u, far } = this.plants.Cane.where(p, this.at, this.stride, this.over);
    const z = 0.16 + under;
    const x = 0.165 * this.height;
    const wrist = this.joint('LeftHand');
    this.tip.set(x + 0.02, ground(z) + Math.min(0.06, far * 0.12) * Math.sin(Math.PI * u), z);
    const hand = 0.17 + (z - 0.17) * 0.4;
    const long = this.joint('Hips').y * 0.9;
    this.grip.set(x, this.tip.y + Math.sqrt(long * long - (z - hand) ** 2), hand);
    const top = this.joint('LeftArm').clone().applyMatrix4(this.world[this.index.LeftShoulder]);
    // Until he needs it the arm only half reaches for it.
    const free = this.place('LeftForeArm', wrist, new Vector3());
    const elbow = this.place('LeftArm', this.joint('LeftForeArm'), new Vector3());
    const bend = elbow.sub(top.clone().add(free).multiplyScalar(0.5)).normalize();
    this.reach(
      ['LeftArm', 'LeftForeArm', 'LeftHand'],
      top,
      free.lerp(new Vector3(0, 0.05, -0.08).add(this.grip), cane),
      bend.lerp(new Vector3(0.42, -0.34, -0.84), cane),
    );
    // The hand and its fingers go where the forearm went.
    const { names, parents } = this.skeleton;
    for (const i of this.order) {
      if (!names[i].startsWith('LeftHand')) continue;
      const joint = this.joints[i];
      this.world[i]
        .makeRotationFromQuaternion(
          names[i] === 'LeftHand'
            ? this.turns[i].clone().slerp(new Quaternion(), cane)
            : this.turns[i],
        )
        .multiply(new Matrix4().makeTranslation(-joint.x, -joint.y, -joint.z))
        .premultiply(new Matrix4().makeTranslation(joint.x, joint.y, joint.z))
        .premultiply(this.world[parents[i]]);
    }
  }
}
