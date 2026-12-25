// Puts the walk on the screen: draws the lit scene, paints over it with brushstrokes, and draws the
// lines of what is not painted yet.
import * as T from 'three';
import {
  ageAt,
  alongPath,
  balloonAt,
  BODIES,
  clamp,
  ease,
  endingAt,
  fallen,
  mix,
  momentAt,
  narrowness,
  pathY,
  placeAt,
  placesFor,
  standAt,
  storyAt,
  TOP,
  type Vec,
} from './climb';
import { clouds, drift } from './clouds';
import { type Motion, Walker } from './gait';
import { brushAway, flight, loadWords, lookUp, paintbrush, setWords } from './motto';
import * as shaders from './shaders';
import * as build from './world';

type Uniforms = Record<string, T.IUniform>;
interface Seeds {
  seat: number[];
  facing: number[];
  density: number;
  from?: number[];
}
/** One place on the screen, in shares of its width and height, and metres away. */
export interface Spot {
  name: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  far: number;
  shown: boolean;
}
export interface Stage {
  resize(width: number, height: number, ratio: number): void;
  /** Asks less of a slow computer: a share of the brushstrokes, and edges smoothed or not. */
  spare(share: number, smooth: boolean): void;
  /** `scroll` runs from 0 to 1, `pointer` from -1 to 1. Answers with where the places are. */
  draw(scroll: number, seconds: number, step: number, pointer: [number, number]): Spot[];
  /** Draws the same out of sight and answers with the milliseconds until it was done. */
  rehearse(scroll: number): Promise<number>;
  /** Lights up one place, the words (`motto`), or nothing. */
  hover(name: string): void;
  /** Takes hold of the plane: `at` is on the screen, from -1 to 1. `null` lets it go. */
  hold(at: [number, number] | null): void;
  dispose(): void;
}

// Three lights for three hours: night, day, sunset.
const SUN: Vec[] = [
  [0.2, 0.28, 0.5],
  [0.86, 0.8, 0.68],
  [1.12, 0.68, 0.4],
];
const SHADE: Vec[] = [
  [0.15, 0.22, 0.44],
  [0.36, 0.43, 0.55],
  [0.46, 0.4, 0.54],
];
const HAZE: Vec[] = [
  [0.13, 0.24, 0.5],
  [0.74, 0.87, 0.95],
  [0.97, 0.66, 0.5],
];
/** Where the sun hangs in the sky, and where its light comes from: at sunset more from the side, as a painter would. */
const SUN_AT: Vec[] = [
  [-0.5, 0.62, 0.3],
  [-0.55, 0.62, 0.42],
  [-0.13, 0.075, -0.99],
];
const LIGHT_AT: Vec[] = [
  [-0.5, 0.62, 0.3],
  [-0.55, 0.62, 0.42],
  [-0.86, 0.36, 0.2],
];
const FAR = 3000;
/** A phone draws only this share of the brushstrokes: on a small screen they lie closer together. */
const FEWER = 0.5;
/** The far shadows are drawn once in this many pictures. */
const FAR_SHADOWS = 4;
/** His shoes stand this much above the path, in metres: the stones are not quite even. */
const SOLE = 0.006;
/** Where the camera looks above the clouds: at the horizon, a little down. */
const LEVEL_LOOK = new T.Vector3(0, -0.045, -1);
/** And at the very end: up at the words, with the valley still under them. */
const SKY_LOOK = new T.Vector3(0, 0.26, -1).normalize();

const blend = (sets: Vec[], hours: Vec, axis: number) =>
  sets[0][axis] * hours[0] + sets[1][axis] * hours[1] + sets[2][axis] * hours[2];

/** Which strokes are painted when only a share of them is: the same rule as in the stroke shader. */
const rankOf = ({ facing }: Seeds, i: number) => facing[4 * i + 3] * 0.5 + 0.5;

/**
 * The strokes in the order they are given up in, without those that are never painted. Then a share
 * of them is simply the first so many, and the graphics card does not hear of the others.
 */
function inOrder<S extends Seeds>(seeds: S, most: number): S {
  const keep = Array.from({ length: seeds.seat.length / 3 }, (_, i) => i)
    .filter((i) => rankOf(seeds, i) <= most)
    .sort((a, b) => rankOf(seeds, a) - rankOf(seeds, b));
  const take = (list: number[] | undefined, size: number) =>
    list?.length ? keep.flatMap((i) => list.slice(size * i, size * (i + 1))) : list;
  const { seat, facing, from, seat2 } = seeds as Seeds & { seat2?: number[] };
  return {
    ...seeds,
    seat: take(seat, 3),
    facing: take(facing, 4),
    from: take(from, 1),
    seat2: take(seat2, 3),
  };
}

class Cast {
  readonly walker: Walker;
  readonly poses: T.DataTexture;
  readonly fade = { value: 0 };
  readonly grow = { value: 0 };
  mesh!: T.Mesh;

  constructor(
    readonly person: build.Person,
    motion: Motion,
  ) {
    this.walker = new Walker(person.head, motion);
    const { rows } = this.walker;
    this.poses = new T.DataTexture(rows, rows.length / 4, 1, T.RGBAFormat, T.FloatType);
  }

  get tall() {
    const [young, old] = this.person.head.shapes;
    return mix(young.height, old.height, this.grow.value);
  }

  /** Where a joint is right now, in the world. */
  joint(name: string, into: T.Vector3, bone = name) {
    const { walker, mesh } = this;
    return walker.place(bone, walker.joint(name), into).applyMatrix4(mesh.matrixWorld);
  }
}

export async function createStage(canvas: HTMLCanvasElement, light: boolean): Promise<Stage> {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  renderer.autoClear = false;
  const loader = new T.TextureLoader();
  const [models, people, motion, writing, brushes, weave] = await Promise.all([
    build.loadPlaces(),
    Promise.all(BODIES.map(build.loadPerson)),
    build.loadMotion(),
    loadWords(),
    loader.loadAsync('/walk/brushes.png'),
    loader.loadAsync('/walk/canvas.png'),
  ]);
  weave.wrapS = weave.wrapT = T.RepeatWrapping;

  const scene = new T.Scene();
  const strokes = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 1, 0.12, FAR);
  const type = T.HalfFloatType;
  const lit = new T.WebGLRenderTarget(1, 1, { count: 2, type, samples: light ? 0 : 4 });
  lit.textures[1].type = T.UnsignedByteType;
  lit.textures[1].minFilter = lit.textures[1].magFilter = T.NearestFilter;
  lit.depthTexture = new T.DepthTexture(1, 1, T.FloatType);
  const paint = new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false });
  const glow = [0, 1].map(() => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false }));
  // Samples cost a phone too much, so there the finished picture is smoothed instead.
  const drawn = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  let soft = light;
  const shadow = (size: number) => {
    const target = new T.WebGLRenderTarget(size, size);
    target.depthTexture = new T.DepthTexture(size, size, T.FloatType);
    return target;
  };
  const shades = [shadow(light ? 1024 : 2048), shadow(light ? 1024 : 2048)];
  const suns = [16, 150].map((r) => new T.OrthographicCamera(-r, r, r, -r, 1, 700));

  const still = new T.DataTexture(new Float32Array(4), 1, 1, T.RGBAFormat, T.FloatType);
  still.needsUpdate = true;
  const shared = {
    hours: { value: new T.Vector3(1, 0, 0) },
    sunAt: { value: new T.Vector3(0, 1, 0) },
    lightAt: { value: new T.Vector3(0, 1, 0) },
    time: { value: 0 },
    drift: { value: 0 },
    sunLight: { value: new T.Vector3() },
    shade: { value: new T.Vector3() },
    haze: { value: new T.Vector3() },
    lamps: { value: 1 },
    /** Heel and toe of each shoe and the tip of the cane, for the shadow under them. */
    treads: { value: Array.from({ length: 6 }, () => new T.Vector4(0, -99, 0, 0.1)) },
    /** From this number on, a thing in the picture is him or something he carries. */
    him: { value: 1 },
    lampAt: { value: build.LAMPS.map(([x, y, z]) => new T.Vector4(x, y + 3.5, z, 1)) },
    nearSun: { value: new T.Matrix4() },
    farSun: { value: new T.Matrix4() },
    nearShade: { value: shades[0].depthTexture },
    farShade: { value: shades[1].depthTexture },
    unproject: { value: new T.Matrix4() },
    beauty: { value: lit.textures[0] },
    info: { value: lit.textures[1] },
    depthMap: { value: lit.depthTexture },
    painted: { value: paint.texture },
    glow: { value: glow[0].texture },
    brushes: { value: brushes },
    canvasMap: { value: weave },
    size: { value: new T.Vector2(1, 1) },
    px: { value: new T.Vector2(1, 1) },
    lens: { value: new T.Vector2() },
    reach: { value: 2 },
    thick: { value: 1 },
    starry: { value: 1 },
    veil: { value: 0 },
    swept: { value: 0 },
    mist: { value: 0 },
    drop: { value: 0 },
    share: { value: 1 },
    // Only bodies have a pose, and only handwriting is written; the others need something to read.
    poses: { value: still as T.Texture },
    grow: { value: 0 },
    written: { value: 1 },
  } satisfies Uniforms;

  const raw = (vertexShader: string, fragmentShader: string, uniforms: Uniforms, options = {}) =>
    new T.RawShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader,
      fragmentShader,
      uniforms: { ...shared, ...uniforms },
      side: T.DoubleSide,
      ...options,
    });

  const casters: { mesh: T.Mesh; lit: T.Material; dark: T.Material; near: boolean }[] = [];
  let ids = 0;
  const add = (
    geometry: T.BufferGeometry,
    uniforms: Uniforms = {},
    { near = true, casts = true } = {},
  ) => {
    ids += 1;
    const own = {
      id: { value: ids / 255 },
      paint: { value: 1 },
      tall: { value: 1 },
      fade: { value: 1 },
      land: { value: 0 },
      aloft: { value: 0 },
      warm: { value: 0 },
      bones: { value: 0 },
      ink: { value: 0 },
      ...uniforms,
    };
    const material = raw(shaders.solidVertex, shaders.solidFragment, own);
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    if (casts)
      casters.push({
        mesh,
        lit: material,
        dark: raw(shaders.solidVertex, shaders.depthFragment, own),
        near,
      });
    return mesh;
  };

  const ribbon: number[] = [];
  for (let i = 0; i < 4; i += 1) ribbon.push(i / 3, -1, i / 3, 1);
  const quads = [0, 1, 2].flatMap((i) => [
    2 * i,
    2 * i + 1,
    2 * i + 2,
    2 * i + 1,
    2 * i + 3,
    2 * i + 2,
  ]);
  const painted: { g: T.InstancedBufferGeometry; seeds: Seeds }[] = [];
  const sown = <S extends Seeds>(seeds: S) => (light ? inOrder(seeds, FEWER) : seeds);
  const brush = (seeds: Seeds, broadness: number, uniforms: Uniforms, defines = {}) => {
    const g = new T.InstancedBufferGeometry();
    g.setIndex(quads);
    g.setAttribute('position', new T.Float32BufferAttribute(ribbon, 2));
    g.setAttribute('seat', new T.InstancedBufferAttribute(new Float32Array(seeds.seat), 3));
    g.setAttribute('facing', new T.InstancedBufferAttribute(new Float32Array(seeds.facing), 4));
    g.instanceCount = seeds.seat.length / 3;
    g.boundingSphere = new T.Sphere(undefined, Infinity);
    painted.push({ g, seeds });
    const dense = { value: seeds.density };
    const material = raw(
      shaders.strokeVertex,
      shaders.strokeFragment,
      { broadness: { value: broadness * (light ? 1.35 : 1) }, dense, ...uniforms },
      { defines, transparent: true, depthTest: false, depthWrite: false },
    );
    const mesh = new T.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    strokes.add(mesh);
    return { mesh, dense };
  };

  // The sky is a screen of its own behind everything. It comes last, and only where nothing hides it:
  // it is the most work of all, and half of it is behind the hill.
  const screen = new T.BufferGeometry();
  screen.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const sky = new T.Mesh(
    screen,
    raw(shaders.screenVertex, shaders.skyFragment, {}, { depthWrite: false }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 2;
  scene.add(sky);
  brush(sown(build.sowSky(light ? 7000 : 15000)), 0.0125, {}, { DOME: '' });

  // The hill comes after what stands on it, for the same reason.
  add(build.hill(), { land: { value: 1 } }, { casts: false }).renderOrder = 1;
  const path = build.sidewalk();
  add(path, {}, { casts: false });
  add(build.lamps());
  brush(sown(build.sowHill(false, light ? 12000 : 34000)), 0.0075, {});
  brush(sown(build.sowHill(true, light ? 14000 : 36000)), 0.0085, {});
  brush(sown(build.sow(path, light ? 9000 : 22000)), 0.0072, {});

  let layout = placesFor(1.6);
  const places = layout.places.map((place, i) => {
    const { geometry, tall } = models[place.name];
    const uniforms = {
      paint: { value: 0 },
      tall: { value: tall },
      aloft: { value: 1 },
      warm: { value: 0 },
    };
    const mesh = add(geometry, uniforms, { near: false });
    const seeds = sown(build.sow(geometry, light ? 3500 : 9000));
    const box = new T.Box3().setFromBufferAttribute(
      geometry.attributes.position as T.BufferAttribute,
    );
    return { i, name: place.name, mesh, uniforms, seeds, box, dabs: brush(seeds, 0.0044, {}) };
  });
  const palms = layout.palms.map(() => {
    const uniforms = { paint: { value: 0 }, tall: { value: models.palms.tall } };
    return { mesh: add(models.palms.geometry, uniforms, { near: false }), uniforms };
  });
  const setPalms = () =>
    palms.forEach(({ mesh }, i) => {
      const [angle, away, scale] = layout.palms[i];
      const a = (angle * Math.PI) / 180;
      mesh.position.set(Math.sin(a) * away, 0, -Math.cos(a) * away);
      mesh.scale.setScalar(scale);
    });
  setPalms();
  const palmBox = new T.Box3().setFromBufferAttribute(
    models.palms.geometry.attributes.position as T.BufferAttribute,
  );
  const flyers = [
    { name: 'balloon', size: 1.15 },
    { name: 'balloon2', size: 1.4 },
    { name: 'balloon3', size: 1.4 },
  ].map(({ name, size }) => {
    const uniforms = { paint: { value: 0 }, tall: { value: models[name].tall } };
    const mesh = add(models[name].geometry, uniforms, { near: false, casts: false });
    mesh.scale.setScalar(size);
    return { mesh, uniforms };
  });
  const jet = {
    paint: { value: 0 },
    tall: { value: models.plane.tall },
    warm: { value: 0 },
  };
  const jetliner = add(models.plane.geometry, jet, { near: false, casts: false });
  // Its twin at the end belongs to the words.
  const taxi = { ...jet, paint: { value: 1 }, warm: { value: 0.85 } };
  const plane = add(models.plane.geometry, taxi, { near: false, casts: false });

  shared.him.value = (ids + 0.5) / 255;
  const cast = people.map((person) => {
    const one = new Cast(person, motion);
    const uniforms = { poses: { value: one.poses }, fade: one.fade, grow: one.grow };
    one.mesh = add(person.geometry, { ...uniforms, bones: { value: 1 } });
    const seeds = sown(build.sow(person.geometry, light ? 4500 : 10000));
    const dabs = brush(seeds, 0.0036, uniforms, { BONES: '' });
    for (const name of ['joint', 'weight']) {
      const source = person.geometry.attributes[name];
      const values = new Float32Array(seeds.from.length * 4);
      seeds.from.forEach((vertex, k) => {
        for (let c = 0; c < 4; c += 1) values[4 * k + c] = source.getComponent(vertex, c);
      });
      dabs.mesh.geometry.setAttribute(name, new T.InstancedBufferAttribute(values, 4));
    }
    dabs.mesh.geometry.setAttribute(
      'seat2',
      new T.InstancedBufferAttribute(new Float32Array(seeds.seat2), 3),
    );
    const cloth = build.drape(person);
    const shawl = add(cloth.geometry, { ...uniforms, bones: { value: 1 } });
    return { one, dabs, density: seeds.density, cloth, shawl };
  });
  const scarf = build.scarf();
  add(scarf.geometry);
  const caneFade = { value: 0 };
  const caseFade = { value: 0 };
  const cane = add(build.cane(), { fade: caneFade });
  const suitcase = add(build.suitcase(), { fade: caseFade });
  const paper = add(build.paperPlane(), { veil: { value: 0 } });

  // The words stand in the sky as one thing: move `motto` and all of it moves.
  const motto = new T.Object3D();
  const written = { value: 0 };
  const letters = writing.words.map(({ geometry }) => {
    const uniforms = { written, warm: { value: 0 } };
    const ink = { value: 1 };
    const mesh = add(geometry, { ...uniforms, ink }, { near: false, casts: false });
    const seeds = sown(build.sow(geometry, light ? 2600 : 6500));
    const box = new T.Box3().setFromBufferAttribute(
      geometry.attributes.position as T.BufferAttribute,
    );
    const dabs = brush(seeds, 0.0042, uniforms, { WRITTEN: '' });
    const source = geometry.attributes.heading;
    dabs.mesh.geometry.setAttribute(
      'heading',
      new T.InstancedBufferAttribute(
        Float32Array.from({ length: seeds.from.length * 3 }, (_, i) =>
          source.getComponent(seeds.from[Math.floor(i / 3)], i % 3),
        ),
        3,
      ),
    );
    return { mesh, uniforms, box, density: seeds.density, dabs };
  });
  const quill = add(paintbrush(), { warm: { value: 0.35 } }, { near: false, casts: false });
  const route = flight();
  const trailFade = { value: 0 };
  const trail = add(route.trail, { fade: trailFade }, { near: false, casts: false });
  const planeBox = new T.Box3().setFromBufferAttribute(
    models.plane.geometry.attributes.position as T.BufferAttribute,
  );
  let lines = setWords(
    writing.words.map(({ wide }) => wide),
    false,
  );

  const pass = (fragment: string, uniforms: Uniforms = {}, options = {}) => {
    const mesh = new T.Mesh(
      screen,
      raw(shaders.screenVertex, fragment, uniforms, {
        depthTest: false,
        depthWrite: false,
        ...options,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  };
  const coat = pass(shaders.groundFragment);
  const blur = {
    from: { value: null as T.Texture | null },
    step1: { value: new T.Vector2() },
    first: { value: 1 },
  };
  const bloom = pass(shaders.glowFragment, blur);
  const finish = pass(shaders.finishFragment);
  const smoothen = pass(shaders.smoothFragment, { drawn: { value: drawn.texture } });

  const sea = clouds(light);
  const puffs = new T.InstancedBufferGeometry();
  puffs.setIndex(quads);
  puffs.setAttribute('position', new T.Float32BufferAttribute(ribbon, 2));
  puffs.setAttribute('heart', new T.InstancedBufferAttribute(sea.heart, 3));
  puffs.setAttribute('out4', new T.InstancedBufferAttribute(sea.out, 4));
  puffs.setAttribute('make', new T.InstancedBufferAttribute(sea.make, 4));
  puffs.instanceCount = sea.count;
  puffs.boundingSphere = new T.Sphere(undefined, Infinity);
  const dream = new T.Mesh(
    puffs,
    raw(
      shaders.cloudVertex,
      shaders.cloudFragment,
      {},
      {
        transparent: true,
        depthTest: false,
        depthWrite: false,
        // The canvas keeps in its alpha how much of it is still free of cloud.
        blending: T.CustomBlending,
        blendSrc: T.SrcAlphaFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        blendSrcAlpha: T.ZeroFactor,
        blendDstAlpha: T.OneMinusSrcAlphaFactor,
      },
    ),
  );
  dream.frustumCulled = false;
  const heavens = new T.Scene();
  heavens.add(dream);

  let aspect = 1;
  let speed = 0;
  let last: Vec | null = null;
  let hovered = '';
  /** Seconds since the last letter was finished. */
  let waited = 0;
  let pull: [number, number] | null = null;
  const grip = new T.Vector3();
  /** Where the tip of the brush was, and how fast it goes. */
  const nib = new T.Vector3();
  const swing = new T.Vector3();
  const way = new T.Quaternion();
  const slant = new T.Quaternion();
  const held = new T.Vector2();
  const at = new T.Vector3();
  const aim = new T.Vector3();
  const spot = new T.Vector3();
  const foot = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);

  const setLight = (hours: Vec) => {
    shared.hours.value.set(...hours);
    const set = (target: T.Vector3, sets: Vec[]) =>
      target.set(blend(sets, hours, 0), blend(sets, hours, 1), blend(sets, hours, 2));
    set(shared.sunLight.value, SUN);
    set(shared.shade.value, SHADE);
    set(shared.haze.value, HAZE);
    set(shared.sunAt.value, SUN_AT).normalize();
    set(shared.lightAt.value, LIGHT_AT).normalize();
    shared.lamps.value = clamp(hours[0] + hours[2] * 0.35);
    shared.starry.value = hours[0];
  };

  const warmTo = (warm: { value: number }, name: string, most = 1) => {
    warm.value += ((name === hovered ? most : 0) - warm.value) * 0.18;
  };

  /** The brush writes for as long as this takes, once: what is written stays. */
  const write = (ending: number, step: number) => {
    if (ending > 0.42) written.value = clamp(written.value + step / 7.5);
    if (written.value >= 1) waited += step;
  };

  /** The point of the screen somebody holds the plane at, among the words. */
  const inHand = () => {
    if (!pull) return null;
    grip.set(pull[0], pull[1], 0.5).unproject(camera).sub(camera.position).normalize();
    const far = (motto.position.z + 9 - camera.position.z) / grip.z;
    return motto.worldToLocal(grip.multiplyScalar(far).add(camera.position));
  };

  /** The words over the valley, the brush that writes them, and the plane that comes when they are done. */
  const setMotto = (ending: number, seconds: number, step: number) => {
    write(ending, step);
    const narrow = aspect < 0.9;
    // As large as the screen allows: the share of the width they fill, at 74 metres.
    const size = Math.min((74 * aspect * (narrow ? 1 : 0.66)) / lines.wide, narrow ? 13.5 : 17);
    motto.position.set(narrow ? 0 : 1, narrow ? 63 : 59, -74);
    motto.scale.setScalar(size);
    motto.rotation.set(-0.1, 0.05 * Math.sin(seconds * 0.35) + held.x * 0.12, 0.045);
    motto.updateMatrixWorld();
    letters.forEach(({ mesh, uniforms, density, dabs }, i) => {
      mesh.visible = dabs.mesh.visible = written.value > 0 && ending > 0;
      warmTo(uniforms.warm, 'motto', 0.22);
      mesh.position.set(...lines.at[i]).applyMatrix4(motto.matrixWorld);
      mesh.quaternion.copy(motto.quaternion);
      mesh.scale.copy(motto.scale);
      mesh.updateMatrixWorld();
      dabs.mesh.matrix.copy(mesh.matrixWorld);
      dabs.dense.value = density / size ** 2;
    });
    setQuill(size, step);
    quill.visible &&= ending > 0;
    setPlane(seconds, step, size, narrow);
    plane.visible = waited > 0 && ending > 0;
    trail.visible &&= ending > 0;
  };

  const setQuill = (size: number, step: number) => {
    const away = brushAway(written.value, waited);
    quill.visible = written.value > 0 && away < 1;
    if (!quill.visible) return;
    const touches = writing.tip(written.value, lines.at, spot);
    // The hand leans with the stroke, a little late.
    aim.copy(spot).sub(nib).divideScalar(Math.max(step, 0.004)).clampLength(0, 9);
    swing.lerp(aim, 1 - Math.exp(-step * 6));
    nib.copy(spot);
    spot.x += away * 2.4;
    spot.y += away * 1.5;
    spot.z += away * 1.4 + (touches ? 0 : 0.02);
    aim.set(0.62 - swing.x * 0.035, 0.86 - swing.y * 0.03, 0.62).normalize();
    quill.quaternion.setFromUnitVectors(up, aim).premultiply(motto.quaternion);
    quill.position.copy(spot).applyMatrix4(motto.matrixWorld);
    quill.scale.setScalar(size * 0.82);
  };

  const setPlane = (seconds: number, step: number, size: number, narrow: boolean) => {
    const joined = pull ? 1 : ease(waited, 0.3, 2.4);
    trailFade.value = ease(waited, 1.6, 2.6);
    trail.visible = trailFade.value > 0;
    if (waited <= 0) return;
    route.fly(seconds, step, inHand(), narrow ? 1.5 : 1, spot, way);
    // It comes in from beyond the left edge.
    spot.x -= (1 - joined) * lines.wide * (narrow ? 1.2 : 0.8);
    spot.y += (1 - joined) * 0.6;
    plane.position.copy(spot).applyMatrix4(motto.matrixWorld);
    plane.quaternion.copy(slant.copy(motto.quaternion).multiply(way));
    plane.scale.setScalar(((narrow ? 1.05 : 0.95) * size) / planeBox.getSize(aim).x);
    trail.position.copy(motto.position);
    trail.quaternion.copy(motto.quaternion);
    trail.scale.copy(motto.scale);
  };

  const setPlaces = (climbed: number, seconds: number, scroll: number, ending: number) => {
    const here = alongPath(climbed).at;
    for (const { i, mesh, uniforms, seeds, dabs } of places) {
      const now = placeAt(layout.places[i], climbed, here);
      mesh.position.set(...now.at);
      mesh.scale.setScalar(now.scale);
      mesh.quaternion
        .setFromAxisAngle(up, now.yaw)
        .premultiply(
          new T.Quaternion().setFromAxisAngle(
            spot.set(Math.cos(now.facing), 0, Math.sin(now.facing)),
            now.tip,
          ),
        );
      uniforms.paint.value = now.paint;
      uniforms.aloft.value = now.aloft;
      warmTo(uniforms.warm, places[i].name);
      mesh.updateMatrixWorld();
      dabs.mesh.matrix.copy(mesh.matrixWorld);
      dabs.dense.value = seeds.density / now.scale ** 2;
      dabs.mesh.visible = now.paint > 0;
    }
    for (const { mesh, uniforms } of palms) {
      uniforms.paint.value = ease(climbed, 0.55, 0.85);
      mesh.visible = climbed > 0.5;
    }
    const leave = ease(ending, 0, 0.6);
    flyers.forEach(({ mesh, uniforms }, i) => {
      const [x, y, z] = balloonAt(layout.balloons[i], climbed, leave);
      mesh.position.set(
        x + Math.sin(seconds * 0.07 + i * 2) * 3,
        y + Math.sin(seconds * 0.3 + i) * 0.8,
        z,
      );
      uniforms.paint.value = ease(climbed, 0.45 + i * 0.1, 0.65 + i * 0.1);
      mesh.visible = climbed > 0.42;
    });
    const over = ease(scroll, 0.84, 1);
    jetliner.visible = scroll > 0.85 && ending < 0.5;
    jet.paint.value = 1;
    jetliner.position.set(
      mix(-95, 26, over) + ending * 260 + Math.sin(seconds * 0.2),
      mix(34, 47, over),
      mix(-70, -105, over),
    );
    jetliner.rotation.set(0, 0.28, 0.13 + Math.sin(seconds * 0.4) * 0.015);
    jetliner.scale.setScalar(1.25);
  };

  /** How far he has come along the ground since the last frame, and how fast that is. */
  const setPace = (here: Vec, step: number) => {
    const forward = last ? last[2] - here[2] : 0;
    const moved = last ? Math.hypot(here[0] - last[0], forward) * Math.sign(forward) : 0;
    last = here;
    speed += (moved / Math.max(step, 0.004) - speed) * (1 - Math.exp(-step * 21));
    return moved;
  };

  /** Where his shoes are, and the cane: the ground is darker right under them. */
  const setTreads = ({ walker, mesh, person, grow }: Cast, leaning: number) => {
    const { shapes } = person.head;
    const heel = mix(shapes[0].heel, shapes[1].heel, grow.value);
    const treads = shared.treads.value;
    (['Left', 'Right'] as const).forEach((side, i) => {
      const ball = walker.joint(`${side}ToeBase`);
      const broad = 0.062 * walker.tall;
      const put = (k: number, z: number, bone: string) => {
        walker.place(bone, aim.set(ball.x, 0, z), spot).applyMatrix4(mesh.matrixWorld);
        treads[k].set(spot.x, spot.y, spot.z, broad);
      };
      put(2 * i, heel + 0.03, `${side}Foot`);
      put(2 * i + 1, ball.z + 0.02, `${side}ToeBase`);
    });
    spot.copy(walker.tip).applyMatrix4(mesh.matrixWorld);
    for (const k of [4, 5]) treads[k].set(spot.x, leaning > 0.5 ? spot.y : -99, spot.z, 0.035);
  };

  const setPerson = (climbed: number, step: number, seconds: number, scroll: number) => {
    const { at: here, yaw } = alongPath(climbed);
    const { ages, coat, cane: leaning, style } = ageAt(climbed);
    const moved = setPace(here, step);
    const index = coat > 0 ? 1 : 0;
    // The coat goes on over the same body: that one stays until it is covered.
    const shown = [coat < 1, coat > 0];
    cast.forEach(({ one }, i) => {
      if (shown[i] && !one.mesh.visible) one.walker.follow(cast[1 - i].one.walker);
    });
    cast.forEach(({ one, dabs, density, cloth, shawl }, i) => {
      one.fade.value = i ? coat : 1;
      one.mesh.visible = shawl.visible = shown[i];
      dabs.mesh.visible = i ? true : coat < 0.98;
      if (!shown[i]) return;
      one.grow.value = ages[i];
      one.walker.grow(ages[i]);
      one.walker.pose({
        moved,
        speed,
        step,
        seconds,
        style,
        ground: (ahead) => pathY(here[2] - ahead * Math.cos(yaw)) - here[1] + SOLE,
      });
      one.poses.needsUpdate = true;
      one.mesh.position.set(...here);
      one.mesh.rotation.y = Math.PI - yaw;
      one.mesh.updateMatrixWorld();
      cloth.sway(seconds, one.walker.go);
      shawl.position.copy(one.mesh.position);
      shawl.rotation.copy(one.mesh.rotation);
      dabs.mesh.matrix.copy(one.mesh.matrixWorld);
      dabs.dense.value = density * (one.person.head.shapes[0].height / one.tall) ** 2;
    });
    const now = cast[index].one;
    const { tall, walker } = now;
    setTreads(now, leaning);
    now.joint('Neck', spot);
    now.joint('Head', aim, 'Neck').sub(spot).normalize();
    foot.set(Math.sin(yaw), 0, -Math.cos(yaw)).addScaledVector(aim, -foot.dot(aim)).normalize();
    scarf.wind(spot, aim, foot, tall / 1.8);
    caneFade.value = leaning;
    caseFade.value = Math.min(ease(climbed, 0.585, 0.62), 1 - ease(climbed, 0.74, 0.78));
    cane.visible = caneFade.value > 0;
    suitcase.visible = caseFade.value > 0;
    if (cane.visible) {
      cane.position.copy(walker.grip).applyMatrix4(now.mesh.matrixWorld);
      aim.copy(cane.position).sub(foot.copy(walker.tip).applyMatrix4(now.mesh.matrixWorld));
      cane.scale.set(1, aim.length(), 1);
      cane.quaternion.setFromUnitVectors(up, aim.normalize());
      cane.quaternion.multiply(new T.Quaternion().setFromAxisAngle(up, Math.PI - yaw));
    }
    if (suitcase.visible) {
      now.joint('RightHandMiddle1', suitcase.position);
      suitcase.position.y -= 0.02;
      suitcase.scale.setScalar(mix(0.6, 1, caseFade.value));
      suitcase.rotation.set(Math.sin(walker.phase * Math.PI * 2 - 0.6) * 0.1 * walker.go, -yaw, 0);
    }
    // A paper plane goes ahead of him the whole way, and out over the valley at the end.
    const out = ease(scroll, 0.64, 0.75);
    const ahead = alongPath(climbed + 0.035).at;
    const x = ahead[0] + 0.45 * Math.sin(seconds * 0.8) + 0.35;
    paper.position.set(
      mix(x, 7, out),
      mix(ahead[1] + tall + 0.25 + 0.2 * Math.sin(seconds * 1.3), TOP + 5.5, out),
      mix(ahead[2] - 0.4, -26, out),
    );
    paper.rotation.set(
      0.16 + 0.12 * Math.cos(seconds * 1.3),
      -yaw - 0.2 * Math.cos(seconds * 0.8),
      -0.32 * Math.cos(seconds * 0.8),
    );
    paper.scale.setScalar(mix(0.42, 1.6, out));
    return here;
  };

  const setCamera = (
    scroll: number,
    aloft: number,
    ending: number,
    here: Vec,
    pointer: [number, number],
    step: number,
  ) => {
    held.x += (pointer[0] - held.x) * (1 - Math.exp(-step * 3));
    held.y += (pointer[1] - held.y) * (1 - Math.exp(-step * 3));
    const { eye, aim: look, view } = standAt(scroll, here, aspect);
    at.set(eye[0] + held.x * 0.22, eye[1] - held.y * 0.12, eye[2]);
    at.y = Math.max(at.y, pathY(at.z) + 0.35);
    aim.set(...look);
    // Above the clouds first, looking level; then down through them to where he stands.
    at.y += 47 * aloft;
    at.z += 84 * aloft ** 1.15;
    aim.sub(at);
    const rise = lookUp(ending);
    // Over his hat, so that the words have the evening to themselves.
    at.y += 1.5 * rise;
    aim.y += 47 * aloft;
    aim.z += 84 * aloft ** 1.15;
    aim
      .normalize()
      .lerp(LEVEL_LOOK, ease(aloft, 0, 0.8))
      .lerp(SKY_LOOK, rise)
      .add(at);
    camera.position.copy(at);
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    camera.fov = mix(mix(view, 52, aloft), 50, rise) + narrowness(aspect) * 12;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const e = camera.projectionMatrix.elements;
    shared.lens.value.set(e[10], e[14]);
    shared.unproject.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
  };

  /** Above the clouds the paper plane leads the way down. */
  const setGlider = (aloft: number, seconds: number) => {
    const t = ease(aloft, 0.02, 0.35);
    const swing = Math.sin(seconds * 0.55);
    spot
      .set(1.7 * swing + 0.4, 0.55 + 0.35 * Math.sin(seconds * 0.9), -9)
      .applyMatrix4(camera.matrixWorld);
    paper.position.lerp(spot, t);
    paper.rotation.set(
      mix(paper.rotation.x, 0.1 * Math.cos(seconds * 0.9), t),
      mix(paper.rotation.y, -0.35 * Math.cos(seconds * 0.55), t),
      mix(paper.rotation.z, -0.45 * Math.cos(seconds * 0.55), t),
    );
    paper.scale.setScalar(mix(paper.scale.x, 1.15, t));
  };

  /** How high on the screen the far edge of the lookout is: what is lower than that is behind it. */
  const brink = () => {
    spot.set(0, TOP + 0.2, -3.8).applyMatrix4(camera.matrixWorldInverse);
    return spot.z > -1 ? -9 : spot.applyMatrix4(camera.projectionMatrix).y;
  };

  /** Where each finished place is on the screen, in shares of its width and height. */
  const spots = (climbed: number, ending: number): Spot[] => {
    const edge = brink();
    const show = (name: string, mesh: T.Mesh, box: T.Box3, done: number): Spot => {
      const [low, high] = [new T.Vector2(9, 9), new T.Vector2(-9, -9)];
      let behind = false;
      for (let i = 0; i < 8; i += 1) {
        spot
          .set(
            i & 1 ? box.max.x : box.min.x,
            i & 2 ? box.max.y : box.min.y,
            i & 4 ? box.max.z : box.min.z,
          )
          .applyMatrix4(mesh.matrixWorld)
          .applyMatrix4(camera.matrixWorldInverse);
        behind ||= spot.z > -1;
        spot.applyMatrix4(camera.projectionMatrix);
        low.set(Math.min(low.x, spot.x), Math.min(low.y, spot.y));
        high.set(Math.max(high.x, spot.x), Math.max(high.y, spot.y));
      }
      return {
        name,
        left: low.x / 2 + 0.5,
        right: high.x / 2 + 0.5,
        top: 0.5 - high.y / 2,
        bottom: 0.5 - low.y / 2,
        far: mesh.position.distanceTo(camera.position),
        shown: !behind && done >= 1 && high.y > edge,
      };
    };
    return [
      ...places.map(({ name, mesh, uniforms, box }) =>
        show(name, mesh, box, ending < 0.2 ? uniforms.paint.value : 0),
      ),
      show('palms', palms[0].mesh, palmBox, climbed >= 0.97 && ending < 0.2 ? 1 : 0),
      ...letters.map(({ mesh, box }) => show('motto', mesh, box, ending > 0.4 ? written.value : 0)),
      show('plane', plane, planeBox, ending > 0.4 && waited > 2 ? 1 : 0),
    ];
  };

  let turn = 0;
  const castShadows = (here: Vec) => {
    // The far shadows, of whole buildings, hardly move: one picture in four is enough for them.
    const far = turn % FAR_SHADOWS === 0;
    turn += 1;
    suns.forEach((eye, i) => {
      if (i && !far) return;
      if (i) aim.set(0, 8, -110);
      else aim.set(here[0], here[1] + 1, here[2] - 4);
      eye.position.copy(shared.lightAt.value).multiplyScalar(320).add(aim);
      eye.lookAt(aim);
      eye.updateMatrixWorld();
      eye.updateProjectionMatrix();
      (i ? shared.farSun : shared.nearSun).value.multiplyMatrices(
        eye.projectionMatrix,
        eye.matrixWorldInverse,
      );
    });
    const shown = scene.children.map((child) => child.visible);
    suns.forEach((eye, i) => {
      if (i && !far) return;
      for (const child of scene.children) child.visible = false;
      casters.forEach(({ mesh, dark, near }) => {
        const k = scene.children.indexOf(mesh);
        mesh.visible = near === !i && shown[k];
        mesh.material = dark;
      });
      renderer.setRenderTarget(shades[i]);
      renderer.clear();
      renderer.render(scene, eye);
    });
    casters.forEach(({ mesh, lit: material }) => (mesh.material = material));
    scene.children.forEach((child, i) => (child.visible = shown[i]));
  };

  const full = (mesh: T.Mesh, target: T.WebGLRenderTarget | null) => {
    renderer.setRenderTarget(target);
    renderer.render(mesh, camera);
  };

  const inShadow = (on: boolean) =>
    casters.forEach((each) => (each.mesh.material = on ? each.dark : each.lit));

  /** Waits until the graphics card has done what it was given, while the page goes on. */
  const idle = () =>
    new Promise<void>((done) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const until = performance.now() + 4000;
      const look = () => {
        const over = !sync || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED;
        if (over || performance.now() > until) done();
        else setTimeout(look, 4);
      };
      look();
    });

  /** Has every shader ready before the first picture, without holding up the page. */
  const prepare = async () => {
    const passes: [T.Object3D, T.WebGLRenderTarget | null][] = [
      ...scene.children.map((child): [T.Object3D, T.WebGLRenderTarget] => [child, lit]),
      [coat, paint],
      ...strokes.children.map((child): [T.Object3D, T.WebGLRenderTarget] => [child, paint]),
      [dream, paint],
      [bloom, glow[0]],
      [finish, light ? drawn : null],
    ];
    if (light) passes.push([smoothen, null]);
    const compile = ([thing, target]: (typeof passes)[number]) => {
      renderer.setRenderTarget(target);
      return renderer.compileAsync(thing, camera);
    };
    inShadow(true);
    const dark = compile([scene, shades[0]]);
    inShadow(false);
    await Promise.all([dark, ...passes.map(compile)]);
    await idle();
    // Asked now, before there is anything to draw, the driver answers at once.
    renderer.info.programs?.forEach((program) => program.getUniforms());
    // The first drawing with each shader takes long: one at a time.
    for (const [thing, target] of passes) {
      renderer.setRenderTarget(target);
      renderer.render(thing, camera);
      await idle();
    }
  };
  await prepare();

  const draw: Stage['draw'] = (whole, seconds, step, pointer) => {
    const scroll = storyAt(whole);
    const fall = fallen(whole);
    const ending = endingAt(whole);
    const aloft = 1 - ease(fall);
    const { climbed, hours } = momentAt(scroll);
    shared.time.value = seconds;
    shared.drift.value = drift(seconds);
    setLight(hours);
    setPlaces(climbed, seconds, scroll, ending);
    const here = setPerson(climbed, step, seconds, scroll);
    setCamera(scroll, aloft, ending, here, pointer, step);
    setMotto(ending, seconds, step);
    if (aloft > 0) setGlider(aloft, seconds);
    shared.veil.value = ease(aloft, 0.45, 0.8);
    // Down through the last of the cloud: the mist closes, the puffs go, and it opens on the hill.
    shared.swept.value = ease(fall, 0.46, 0.68);
    shared.mist.value = ease(fall, 0.3, 0.56) * (1 - ease(fall, 0.66, 0.98));
    shared.drop.value = fall * 2.6;
    scene.updateMatrixWorld();
    castShadows(here);
    renderer.setRenderTarget(lit);
    renderer.clear();
    renderer.render(scene, camera);
    full(coat, paint);
    renderer.render(strokes, camera);
    if (fall < 1) renderer.render(heavens, camera);
    [paint, glow[0]].forEach((source, i) => {
      blur.from.value = source.texture;
      blur.first.value = i ? 0 : 1;
      blur.step1.value.set(i ? 0 : 1.3 / glow[0].width, i ? 1.3 / glow[0].height : 0);
      full(bloom, glow[i]);
    });
    shared.glow.value = glow[1].texture;
    full(finish, soft ? drawn : null);
    if (soft) full(smoothen, null);
    return spots(climbed, ending);
  };

  return {
    resize(width, height, ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      aspect = w / h;
      layout = placesFor(aspect);
      setPalms();
      lines = setWords(
        writing.words.map(({ wide }) => wide),
        aspect < 0.9,
      );
      route.lay(lines.wide, lines.high);
      lit.setSize(w, h);
      paint.setSize(w, h);
      if (light) drawn.setSize(w, h);
      glow.forEach((target) => target.setSize(Math.ceil(w / 5), Math.ceil(h / 5)));
      shared.size.value.set(w, h);
      shared.px.value.set(1 / w, 1 / h);
      shared.reach.value = Math.max(1.5, h * 0.0024);
      shared.thick.value = Math.max(0.8, h / 1150);
    },
    spare(share, smooth) {
      shared.share.value = light ? share * FEWER : share;
      if (light)
        for (const { g, seeds } of painted) {
          let count = 0;
          while (count < seeds.seat.length / 3 && rankOf(seeds, count) <= shared.share.value)
            count += 1;
          g.instanceCount = count;
        }
      soft = smooth && light;
      const samples = smooth && !light ? 4 : 0;
      if (lit.samples === samples) return;
      lit.samples = samples;
      lit.dispose();
    },
    draw,
    async rehearse(whole) {
      const from = performance.now();
      draw(whole, 0, 1 / 60, [0, 0]);
      await idle();
      return performance.now() - from;
    },
    hover(name) {
      hovered = name;
    },
    hold(at) {
      pull = at;
    },
    dispose() {
      for (const each of [scene, strokes, heavens])
        each.traverse((o) => {
          if (!(o instanceof T.Mesh)) return;
          (o.geometry as T.BufferGeometry).dispose();
          (o.material as T.Material).dispose();
        });
      for (const target of [lit, paint, drawn, ...glow, ...shades]) target.dispose();
      renderer.dispose();
      // The canvas may be drawn on again, and keeps how the last scene unpacked its pictures.
      const gl = renderer.getContext();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    },
  };
}
