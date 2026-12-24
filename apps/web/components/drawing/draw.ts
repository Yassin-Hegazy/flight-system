/**
 * Redraws one finished picture the way it was made. The score (public/sketch/*.json) holds every
 * stroke our drawing scripts made, in order; the colours come from the picture itself, so what the
 * hand uncovers is exactly the picture that stays.
 */
interface Score {
  w: number;
  h: number;
  /** Groups in order: their share of the time, and their strokes, or 0 for the big wet brush. */
  g: [share: number, strokes: number[][] | 0][];
}

export interface Manner {
  /** The score's address. */
  score: string;
  seconds: number;
  /** How small the picture is when he starts; it grows to its full size while he works. */
  from: number;
  /** The hand's width, as a share of the picture's. */
  hand: number;
}

/** One stroke of the pen, one wash (its first number is -1) or the big brush, with its time. */
interface Move {
  from: number;
  to: number;
  stroke: number[] | null;
}

const HAND = { src: '/sketch/hand.webp', width: 848, height: 540, tipX: 30, tipY: 409 };
/** Wider than this the drawing costs more than it shows; the still picture is sharp afterwards. */
const MAX_WIDTH = 1800;
/** The washes settle over this many frames. */
const SETTLE = 12;
const FLOOD_ROWS = 5;
/** The last line is drawn by this share of the time; then the hand leaves the page. */
const LAST_LINE = 0.93;

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext('2d', { willReadFrequently: false });
  if (!context) throw new Error('No canvas.');
  return { canvas, context };
};

/** Long strokes take longer, but not by as much as they are longer: a hand speeds up. */
const effort = (stroke: number[]) =>
  stroke[0] < 0
    ? 1.2
    : Math.hypot(stroke.at(-2)! - stroke[1], stroke.at(-1)! - stroke[2]) ** 0.55 + 1.2;

function movesOf(score: Score): Move[] {
  const total = score.g.reduce((sum, [share]) => sum + share, 0);
  const moves: Move[] = [];
  let at = 0;
  for (const [share, strokes] of score.g) {
    if (!strokes) {
      moves.push({ from: at / total, to: (at + share) / total, stroke: null });
      at += share;
      continue;
    }
    const efforts = strokes.map(effort);
    const all = efforts.reduce((sum, one) => sum + one, 0);
    strokes.forEach((stroke, index) => {
      const from = at / total;
      at += (share * efforts[index]) / all;
      moves.push({ from, to: at / total, stroke });
    });
  }
  return moves;
}

/**
 * The picture taken apart by how dark it is: only its ink, which is what the pen leaves before there
 * is any colour, or everything but the ink.
 */
function partOf(picture: HTMLCanvasElement, part: 'ink' | 'paint'): HTMLCanvasElement {
  const { canvas, context } = canvasOf(picture.width, picture.height);
  context.drawImage(picture, 0, 0);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const light = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    const ink = Math.max(0, Math.min(255, (165 - light) * 4));
    data[i + 3] = part === 'ink' ? ink : 255 - ink;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/**
 * The picture before `strokes` were written on it: along them, the colours of the paint around them.
 * Without it the big brush would uncover the words before he has written them.
 */
function without(picture: HTMLCanvasElement, strokes: number[][], scale: number) {
  if (!strokes.length) return picture;
  const { canvas, context } = canvasOf(picture.width, picture.height);
  const small = canvasOf(picture.width / 14, picture.height / 14);
  small.context.imageSmoothingQuality = 'high';
  small.context.drawImage(partOf(picture, 'paint'), 0, 0, small.canvas.width, small.canvas.height);
  // Drawn over itself until nothing is see-through where the ink was.
  for (let i = 0; i < 5; i += 1) context.drawImage(small.canvas, 0, 0, canvas.width, canvas.height);
  const around = context.createPattern(canvas, 'no-repeat')!;
  around.setTransform(new DOMMatrix().scale(1 / scale));
  const plain = canvasOf(picture.width, picture.height);
  plain.context.drawImage(picture, 0, 0);
  plain.context.scale(scale, scale);
  plain.context.lineCap = plain.context.lineJoin = 'round';
  plain.context.strokeStyle = around;
  for (const stroke of strokes) {
    if (stroke[0] < 0) continue;
    plain.context.lineWidth = stroke[0] * 2 + 7;
    trace(plain.context, stroke);
    plain.context.stroke();
  }
  return plain.canvas;
}

const trace = (context: CanvasRenderingContext2D, stroke: number[]) => {
  context.beginPath();
  context.moveTo(stroke[1], stroke[2]);
  for (let i = 3; i < stroke.length; i += 2) context.lineTo(stroke[i], stroke[i + 1]);
};

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/** The paper being drawn on: the pen's lines, the washes, and the big brush. */
class Paper {
  readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly picture: HTMLCanvasElement;
  /** The picture without what is written after the big brush. */
  private readonly painted: HTMLCanvasElement;
  private readonly ink: CanvasPattern;
  private readonly colour: CanvasPattern;
  private readonly brush: CanvasRenderingContext2D;
  private readonly scale: number;
  private washes: { stroke: number[]; age: number }[] = [];
  private flooded = 0;
  /** Where the pen is, in the picture's own units. */
  tip: { x: number; y: number };

  constructor(
    still: HTMLImageElement,
    private readonly score: Score,
    width: number,
  ) {
    const scale = Math.min(1, width / score.w);
    const size = [score.w * scale, score.h * scale] as const;
    const picture = canvasOf(...size);
    picture.context.drawImage(still, 0, 0, picture.canvas.width, picture.canvas.height);
    this.picture = picture.canvas;
    const paper = canvasOf(...size);
    this.canvas = paper.canvas;
    this.context = paper.context;
    this.scale = scale;
    const unscaled = new DOMMatrix().scale(1 / scale);
    const flood = score.g.findIndex(([, strokes]) => !strokes);
    const later = flood < 0 ? [] : score.g.slice(flood + 1).flatMap(([, strokes]) => strokes || []);
    this.painted = without(picture.canvas, later, scale);
    this.ink = paper.context.createPattern(partOf(picture.canvas, 'ink'), 'no-repeat')!;
    this.colour = paper.context.createPattern(picture.canvas, 'no-repeat')!;
    this.ink.setTransform(unscaled);
    this.colour.setTransform(unscaled);
    paper.context.scale(scale, scale);
    paper.context.lineCap = paper.context.lineJoin = 'round';
    const radius = (score.h / FLOOD_ROWS) * 1.15 * scale;
    this.brush = canvasOf(radius * 2, radius * 2).context;
    this.tip = { x: score.w * 0.9, y: score.h * 1.1 };
  }

  stroke(stroke: number[]) {
    if (stroke[0] < 0) {
      this.washes.push({ stroke, age: 0 });
      return;
    }
    // On dry paper only the ink; over the paint, the picture as it is.
    this.context.strokeStyle = this.flooded ? this.colour : this.ink;
    this.context.lineWidth = stroke[0] * 2 + 9;
    trace(this.context, stroke);
    this.context.stroke();
    this.tip = { x: stroke.at(-2)!, y: stroke.at(-1)! };
  }

  /** The washes laid down so far darken a little each frame, as wet paint does. */
  settle() {
    const { context } = this;
    context.globalAlpha = 0.2;
    context.fillStyle = context.strokeStyle = this.colour;
    context.lineWidth = 14;
    for (const wash of this.washes) {
      wash.age += 1;
      trace(context, wash.stroke);
      context.closePath();
      context.fill();
      context.stroke();
    }
    context.globalAlpha = 1;
    this.washes = this.washes.filter(({ age }) => age < SETTLE);
  }

  /** The big brush, back and forth over the whole picture, up to `share` of the way. */
  flood(share: number) {
    const { score, brush, scale } = this;
    const radius = brush.canvas.width / 2;
    for (; this.flooded <= share; this.flooded += 0.008) {
      const row = Math.min(FLOOD_ROWS - 1, Math.floor(this.flooded * FLOOD_ROWS));
      const along = this.flooded * FLOOD_ROWS - row;
      const x = (row % 2 ? 1 - along : along) * score.w;
      const y = ((row + 0.5) * score.h) / FLOOD_ROWS;
      brush.globalCompositeOperation = 'copy';
      brush.drawImage(this.painted, radius - x * scale, radius - y * scale);
      brush.globalCompositeOperation = 'destination-in';
      const soft = brush.createRadialGradient(radius, radius, radius * 0.3, radius, radius, radius);
      soft.addColorStop(0, '#000');
      soft.addColorStop(1, '#0000');
      brush.fillStyle = soft;
      brush.fillRect(0, 0, radius * 2, radius * 2);
      const reach = radius / scale;
      this.context.drawImage(brush.canvas, x - reach, y - reach, reach * 2, reach * 2);
      this.tip = { x, y };
    }
  }

  /** The finished picture comes through, so nothing jumps when the still one takes over. */
  finish(alpha: number) {
    this.context.globalAlpha = alpha;
    this.context.drawImage(this.picture, 0, 0, this.score.w, this.score.h);
    this.context.globalAlpha = 1;
  }
}

async function scoreAt(address: string, signal: AbortSignal): Promise<Score> {
  const answer = await fetch(address, { signal });
  if (!answer.ok) throw new Error(`No score at ${address}.`);
  return (await answer.json()) as Score;
}

async function newHand(): Promise<HTMLImageElement> {
  const hand = new Image(HAND.width, HAND.height);
  hand.src = HAND.src;
  hand.alt = '';
  hand.dataset.hand = '';
  hand.dataset.testid = 'drawing-hand';
  hand.style.cssText =
    'position:absolute;left:0;top:0;max-width:none;height:auto;pointer-events:none;transform-origin:0 0';
  await hand.decode();
  return hand;
}

/**
 * Draws the picture inside `sheet` until it is finished or `signal` says stop. `onStart` is called
 * once everything is loaded and the first line is about to be drawn.
 */
export async function draw(
  sheet: HTMLElement,
  manner: Manner,
  signal: AbortSignal,
  onStart: () => void,
): Promise<void> {
  const still = sheet.querySelector('img');
  if (!still) return;
  const [score, hand] = await Promise.all([
    scoreAt(manner.score, signal),
    newHand(),
    still.decode(),
  ]);
  if (signal.aborted) return;

  const width = sheet.clientWidth;
  const density = Math.min(window.devicePixelRatio || 1, 1.5);
  const paper = new Paper(still, score, Math.min(width * density, MAX_WIDTH));
  paper.canvas.setAttribute('aria-hidden', 'true');
  paper.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  const moves = movesOf(score);
  const unit = width / score.w;

  sheet.append(paper.canvas, hand);
  onStart();
  try {
    await new Promise<void>((resolve) => {
      const start = performance.now();
      const follow = follower(hand, paper, score, width * manner.hand, unit);
      let next = 0;
      /** Everything that is due by now: strokes at once, the big brush bit by bit. */
      const catchUp = (done: number) => {
        while (next < moves.length && moves[next].from <= done) {
          const { from, to, stroke } = moves[next];
          if (stroke) paper.stroke(stroke);
          else {
            paper.flood(Math.min(1, (done - from) / (to - from)));
            if (done < to) return;
          }
          next += 1;
        }
      };
      const frame = (now: number) => {
        const done = Math.min(1, (now - start) / 1000 / manner.seconds);
        if (signal.aborted || done === 1) {
          resolve();
          return;
        }
        catchUp(Math.min(1, done / LAST_LINE));
        paper.settle();
        if (done > LAST_LINE) paper.finish((done - LAST_LINE) / (1 - LAST_LINE));
        const grown = manner.from + (1 - manner.from) * ease(Math.min(1, done / 0.82));
        sheet.style.transform = `scale(${grown})`;
        follow(done);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  } finally {
    sheet.style.transform = '';
    paper.canvas.remove();
    hand.remove();
  }
}

/** The hand follows the pen a little late, tilts as it crosses the page, and leaves at the end. */
function follower(
  hand: HTMLImageElement,
  paper: Paper,
  score: Score,
  size: number,
  unit: number,
): (done: number) => void {
  const share = size / HAND.width;
  hand.style.width = `${size}px`;
  let { x, y } = paper.tip;
  let tilt = 0;
  return (done) => {
    const leaving = Math.max(0, (done - LAST_LINE) / (1 - LAST_LINE));
    const to = leaving ? { x: score.w * 1.05, y: score.h * 1.25 } : paper.tip;
    const pull = leaving ? 0.06 : 0.34;
    x += (to.x - x) * pull;
    y += (to.y - y) * pull;
    tilt += ((x / score.w - 0.5) * 7 - tilt) * 0.1;
    hand.style.opacity = String(Math.min(1, done * 30) * (1 - leaving));
    hand.style.transform =
      `translate(${x * unit}px, ${y * unit}px) rotate(${tilt}deg) ` +
      `translate(${-HAND.tipX * share}px, ${-HAND.tipY * share}px)`;
  };
}
