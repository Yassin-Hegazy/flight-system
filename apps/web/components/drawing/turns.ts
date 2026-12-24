import type { Manner } from './draw';

/**
 * One man, one hand: the pictures in view are drawn one after the other, each once a visit. The
 * state is written on the picture as `data-drawn`: wait (from the server), ready, queued, drawing,
 * done; app/globals.css says what each looks like.
 */
interface Turn {
  stage: HTMLElement;
  /** Pointed at while it waits: the next one, wherever it stands. */
  asked: boolean;
  begin: () => Promise<void>;
}

const finished = new Set<string>();
const queue: Turn[] = [];
let busy = false;

export const isFinished = (name: string) => finished.has(name);

/** The one asked for, or the first on the page. */
function takeNext(): Turn | undefined {
  queue.sort(
    (a, b) =>
      Number(b.asked) - Number(a.asked) ||
      (a.stage.compareDocumentPosition(b.stage) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1),
  );
  return queue.shift();
}

async function nextTurn() {
  // Pictures that come into view together are all in the queue before one is chosen.
  await new Promise(requestAnimationFrame);
  const turn = busy ? undefined : takeNext();
  if (!turn) return;
  busy = true;
  await turn.begin();
  busy = false;
  void nextTurn();
}

/** This much of a picture is in view before he starts on it. */
const IN_VIEW = 0.35;
/** Left behind with less than this share drawn, a picture is started again when it is next reached. */
const ENOUGH = 0.5;

/** Waits for the picture to be reached, then draws it. Returns how to stop. */
export function watch(stage: HTMLElement, name: string, manner: () => Manner): () => void {
  const show = (state: 'ready' | 'queued' | 'drawing' | 'done') => {
    stage.dataset.drawn = state;
  };
  if (finished.has(name) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    show('done');
    return () => {};
  }

  const gone = new AbortController();
  /** The drawing of it that is going on. */
  let attempt: AbortController | undefined;
  let reached = false;

  const wait = () => {
    if (!reached) {
      show('ready');
      return;
    }
    queue.push(turn);
    show('queued');
    void nextTurn();
  };
  const leave = () => {
    const at = queue.indexOf(turn);
    if (at >= 0) queue.splice(at, 1);
  };
  const turn: Turn = {
    stage,
    asked: false,
    begin: async () => {
      attempt = new AbortController();
      const wanted = manner();
      // With others waiting he works a little faster.
      const seconds = wanted.seconds / (queue.length ? 1.3 : 1);
      const share = await drawnShare(stage, { ...wanted, seconds }, attempt.signal, () =>
        show('drawing'),
      );
      attempt = undefined;
      if (share >= ENOUGH) {
        observer.disconnect();
        finished.add(name);
        show('done');
      } else if (!gone.signal.aborted) wait();
    },
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const seen = entries.at(-1)!;
      const was = reached;
      reached = seen.isIntersecting && (reached || seen.intersectionRatio >= IN_VIEW);
      if (attempt) {
        // Out of sight before it was finished: he does not keep the others waiting. It may also be
        // the page that grew while it loaded, and pushed the picture down.
        if (!reached) attempt.abort();
      } else if (reached !== was) {
        leave();
        wait();
      }
    },
    { threshold: [0, IN_VIEW] },
  );
  wait();
  observer.observe(stage);

  const first = () => {
    turn.asked = true;
  };
  const target = stage.closest('a') ?? stage;
  target.addEventListener('pointerenter', first, { signal: gone.signal });
  target.addEventListener('focus', first, { signal: gone.signal });

  return () => {
    gone.abort();
    observer.disconnect();
    leave();
    attempt?.abort();
  };
}

/** Draws the picture, and says how much of it he got done before `signal` stopped him. */
async function drawnShare(
  stage: HTMLElement,
  manner: Manner,
  signal: AbortSignal,
  onStart: () => void,
): Promise<number> {
  let start = Infinity;
  try {
    const { draw } = await import('./draw');
    await draw(stage.firstElementChild as HTMLElement, manner, signal, () => {
      start = performance.now();
      onStart();
    });
  } catch {
    // Something did not load: the finished picture is better than none.
  }
  if (!signal.aborted) return 1;
  return Math.max(0, performance.now() - start) / 1000 / manner.seconds;
}
