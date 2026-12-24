/**
 * How much the walk asks of the graphics card, from the most to the least it can be painted with:
 * pixels for each point of the page, the share of the brushstrokes, and whether edges are smoothed.
 */
export const LEVELS = [
  { ratio: 1.5, share: 1, smooth: true },
  { ratio: 1, share: 0.6, smooth: false },
  { ratio: 0.75, share: 0.45, smooth: false },
];

/** Slower than this and the walk asks for less; phones that save their battery draw 30 a second. */
const ENOUGH = 26;
/** With the least there is, staying slower than this is better told in pictures. */
const LEAST = 20;
/** So many times in a row: one hiccup is no reason to take the 3D away. */
const PATIENCE = 3;
/** Judged over this long, after this long to settle, in milliseconds. */
const WINDOW = 900;
const SETTLE = 500;
/** A wait this long is a page out of sight, not a slow computer. */
const AWAY = 700;

/** Watches how fast the walk is drawn and says when the computer needs less to do. */
export class Pace {
  private spent = -SETTLE;
  private drawn = 0;
  private slow = 0;

  constructor(public level: number) {}

  /** After each picture, with the milliseconds since the one before. */
  after(took: number): 'fine' | 'less' | 'stop' {
    if (took > AWAY) {
      this.rest();
      return 'fine';
    }
    this.spent += took;
    if (this.spent <= 0) return 'fine';
    this.drawn += 1;
    if (this.spent < WINDOW) return 'fine';
    const fps = (this.drawn * 1000) / this.spent;
    this.spent = this.drawn = 0;
    if (this.level < LEVELS.length - 1) {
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
