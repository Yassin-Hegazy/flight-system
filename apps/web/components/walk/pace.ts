/**
 * How much the walk asks of the graphics card, from the most to the least it can be painted with:
 * pixels for each point of the page, the share of the brushstrokes, and whether edges are smoothed.
 */
export interface Level {
  ratio: number;
  share: number;
  smooth: boolean;
}
export const LEVELS: Level[] = [
  { ratio: 1.5, share: 1, smooth: true },
  { ratio: 1, share: 0.6, smooth: false },
  { ratio: 0.75, share: 0.45, smooth: false },
];
/**
 * The same for phones, in smaller steps. Their screens have three pixels to a point, so a picture
 * with one shows its blocks: brushstrokes go first and sharpness last, and edges are always smoothed.
 */
export const PHONE: Level[] = [
  { ratio: 1.5, share: 1, smooth: true },
  { ratio: 1.5, share: 0.6, smooth: true },
  { ratio: 1.25, share: 0.45, smooth: true },
  { ratio: 1, share: 0.45, smooth: true },
  { ratio: 0.75, share: 0.45, smooth: true },
];

/** Slower than this and the walk asks for less; phones that save their battery draw 30 a second. */
const ENOUGH = 26;
/** With the least there is, staying slower than this is better told in pictures. */
const LEAST = 20;
/** So many times in a row: one hiccup is no reason to ask for less, or to take the 3D away. */
const TWICE = 2;
const PATIENCE = 3;
/** This fast for so many times, and there may be room for more. A screen of 90 a second draws 45. */
const PLENTY = 40;
const EARNED = 5;
/** Not that fast for so many times, and there is no room for more: the phone may rest. */
const DOUBTS = 5;
/** Judged over this long, after this long to settle, in milliseconds. */
const WINDOW = 900;
const SETTLE = 500;
/** One wait this long is a page that was out of sight. Several in a row are a phone that is choking. */
const AWAY = 700;
const CHOKING = 3;
/** In milliseconds for one picture: drawn smoothly, and too slow to be worth another try. */
const SMOOTH = 28;
const HOPELESS = 500;
/** A graphics card that was asleep needs a picture or two to wake up. */
const TRIES = 3;

/**
 * Finds out how much this device can draw, before anybody sees it try. `draw` paints one picture at
 * a level, out of sight, and answers with the milliseconds it took. It starts with the least, so
 * that a weak phone is never given more than that. The answer is the best level that runs smoothly,
 * or `null` when even the least is too much.
 */
export async function audition(
  draw: (level: number) => Promise<number>,
  levels = LEVELS,
): Promise<number | null> {
  const best = async (level: number) => {
    let least = Infinity;
    for (let i = 0; i < TRIES && least > SMOOTH; i += 1) {
      least = Math.min(least, await draw(level));
      if (least > HOPELESS) break;
    }
    return least;
  };
  let level = levels.length - 1;
  if ((await best(level)) > 1000 / LEAST) return null;
  while (level > 0 && (await best(level - 1)) <= SMOOTH) level -= 1;
  return level;
}

/**
 * Watches how fast the walk is drawn and says when to ask for less, or for more again. A level that
 * was tried a second time and was too much is not tried any more: `limit` is the best that is left.
 * With `Infinity`, as on computers, nothing is given back.
 */
export class Pace {
  private spent = -SETTLE;
  private drawn = 0;
  private slow = 0;
  private good = 0;
  private doubts = 0;
  private stuck = 0;
  private climbed = false;

  constructor(
    public level: number,
    private readonly levels = LEVELS,
    public limit = Infinity,
  ) {}

  /**
   * Something was given up, and may come back. A phone at rest draws so few pictures that nobody can
   * tell how many it could: while this is true it goes on at full speed, for some seconds, to show it.
   */
  get hopeful() {
    return this.level > this.limit && this.doubts < DOUBTS;
  }

  /** After each picture, with the milliseconds since the one before. At rest fewer are drawn. */
  after(took: number, resting = false): 'fine' | 'less' | 'more' | 'stop' {
    if (took > AWAY) {
      this.settle();
      this.stuck += 1;
      return this.stuck < CHOKING ? 'fine' : 'stop';
    }
    this.stuck = 0;
    this.spent += took;
    if (this.spent <= 0) return 'fine';
    this.drawn += 1;
    if (this.spent < WINDOW) return 'fine';
    const fps = (this.drawn * 1000) / this.spent;
    this.spent = this.drawn = 0;
    const last = this.level === this.levels.length - 1;
    return fps < (last || resting ? LEAST : ENOUGH) ? this.tooSlow(last) : this.fastEnough(fps);
  }

  private tooSlow(last: boolean) {
    this.slow += 1;
    this.good = 0;
    if (this.slow < (last ? PATIENCE : TWICE)) return 'fine';
    if (last) return 'stop';
    this.go(1);
    if (this.climbed) this.limit = this.level;
    this.climbed = false;
    return 'less';
  }

  private fastEnough(fps: number) {
    this.slow = 0;
    if (fps >= PLENTY) {
      this.good += 1;
      this.doubts = 0;
    } else this.doubts += 1;
    if (this.good < EARNED || this.level <= this.limit) return 'fine';
    this.go(-1);
    this.climbed = true;
    return 'more';
  }

  private go(steps: number) {
    this.level += steps;
    this.slow = this.good = this.doubts = 0;
    this.settle();
  }

  private settle() {
    this.spent = -SETTLE;
    this.drawn = 0;
  }
}
