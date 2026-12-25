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
/** The same for phones. */
export const PHONE = LEVELS;

/** Slower than this and the walk asks for less; phones that save their battery draw 30 a second. */
const ENOUGH = 26;
/** With the least there is, staying slower than this is better told in pictures. */
const LEAST = 20;
/** So many times in a row: one hiccup is no reason to take the 3D away. */
const PATIENCE = 3;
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

/** Watches how fast the walk is drawn and says when the computer needs less to do. */
export class Pace {
  private spent = -SETTLE;
  private drawn = 0;
  private slow = 0;
  private stuck = 0;

  constructor(
    public level: number,
    private readonly levels = LEVELS,
    public limit = Infinity,
  ) {}

  /** After each picture, with the milliseconds since the one before. */
  after(took: number): 'fine' | 'less' | 'stop' {
    if (took > AWAY) {
      this.rest();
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
    if (this.level < this.levels.length - 1) {
      if (fps >= ENOUGH) return 'fine';
      this.level += 1;
      this.rest();
      return 'less';
    }
    this.slow = fps < LEAST ? this.slow + 1 : 0;
    return this.slow < PATIENCE ? 'fine' : 'stop';
  }

  private rest() {
    this.spent = -SETTLE;
    this.drawn = 0;
  }
}
