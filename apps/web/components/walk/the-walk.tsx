'use client';

import { useEffect, useRef, useState } from 'react';
import { BUTTON_BRUSHED } from '@/components/ui';
import { cn } from '@/lib/utils';
import { canDraw } from './can-draw';
import { captionAt, ENDING, pictureAt } from './climb';
import { PlaceList, useMarkers } from './markers';
import { useMotto } from './motto-link';
import { audition, LEVELS, Pace, PHONE } from './pace';
import { PlacePicker } from './place-picker';
import type { Stage } from './stage';
import { Stills } from './stills';

const clamp = (value: number) => Math.min(1, Math.max(0, value));

const CAPTION =
  'pointer-events-none absolute inset-x-5 bottom-[7svh] max-w-[600px] transition-[opacity,translate,visibility] duration-700 ease-out md:inset-x-10 xl:left-[72px]';
const TITLE =
  'font-story text-[clamp(2.5rem,5vw,78px)] leading-[1.02] font-semibold tracking-[-0.02em] text-balance text-white [text-shadow:0_2px_28px_rgb(8_10_44/0.6)]';
const TEXT =
  'mt-4 max-w-[440px] text-lg leading-[1.45] font-medium text-white md:text-xl [text-shadow:0_1px_14px_rgb(8_10_44/0.8)]';
const BUTTON = `${BUTTON_BRUSHED} pointer-events-auto text-[clamp(35px,2.3vw,58px)]`;

/** Screens to scroll through, after the first. */
const LONG = 1240;
/** The picture follows the scroll this fast, and jumps when it is left further behind than this. */
const FOLLOW = 10;
const JUMP = 0.2;
/** What this device turned out to manage, for when the traveler comes back to the page. */
let known: Pick<Pace, 'level' | 'limit'> = { level: 0, limit: 0 };
let tooWeak = false;
/** Phones draw at most 60 pictures a second, and half of that while nobody scrolls: they stay cool. */
const EVERY = 1000 / 60 - 4;
const AT_REST = 1000 / 30 - 4;
const REST_AFTER = 1500;

/** The page itself comes first: its words, its pictures and its search. */
const pageLoaded = () =>
  new Promise<void>((done) => {
    if (document.readyState === 'complete') done();
    else window.addEventListener('load', () => done(), { once: true });
  });

export function TheWalk() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<HTMLSpanElement>(null);
  const [caption, setCaption] = useState(0);
  const [picture, setPicture] = useState(0);
  const scene = useRef<Stage | null>(null);
  const loading = useRef<Promise<void>>(Promise.resolve());
  const { node: markers, update } = useMarkers((name) => scene.current?.hover(name));
  const { node: motto, update: updateMotto } = useMotto(scene);
  const [state, setState] = useState<'loading' | 'ready' | 'still'>('loading');

  useEffect(() => {
    const box = section.current;
    const surface = canvas.current;
    if (!box || !surface) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let stage: Stage | null = null;
    let frame = 0;
    let gone = false;
    const phone = window.innerWidth < 800;
    const levels = phone ? PHONE : LEVELS;
    let pace = new Pace(0, levels);
    let before = 0;
    let smooth = -1;
    let moved = 0;
    const aim: [number, number] = [0, 0];

    const progress = () =>
      clamp(-box.getBoundingClientRect().top / (box.offsetHeight - surface.clientHeight));
    const fit = (to: Stage, at: number) => {
      const { ratio, share, smooth: soft } = levels[at];
      to.spare(share, soft);
      // A screen with fewer pixels to a point has that much less to give up.
      const most = Math.min(window.devicePixelRatio, levels[0].ratio);
      to.resize(surface.clientWidth, surface.clientHeight, most * (ratio / levels[0].ratio));
    };
    const resize = () => {
      if (stage) fit(stage, pace.level);
    };
    // The address bar of a phone comes and goes all the time. The scene keeps its size then, and
    // setting it up again would only make the scrolling stutter.
    const shape = () => [surface.clientWidth, surface.clientHeight, window.devicePixelRatio].join();
    let was = shape();
    const onResize = () => {
      if (shape() === was) return;
      was = shape();
      resize();
    };
    const leave = () => {
      stage?.dispose();
      stage = null;
      scene.current = null;
    };
    const isResting = (now: number) => phone && now - moved > REST_AFTER && !pace.hopeful;
    const paint = (now: number, step: number, took: number) => {
      if (!stage || box.getBoundingClientRect().bottom < 0) return;
      const spots = stage.draw(smooth, calm.matches ? 0 : now / 1000, step, aim);
      update(spots, captionAt(smooth) === 3, surface.clientWidth, surface.clientHeight);
      updateMotto(spots);
      const word = pace.after(took, isResting(now));
      if (word === 'less' || word === 'more') resize();
      if (word === 'stop') {
        tooWeak = true;
        leave();
        setState('still');
      }
    };
    const isSoon = (took: number, now: number) =>
      phone && took < (isResting(now) ? AT_REST : EVERY);
    const follow = (target: number, step: number) => {
      // He walks while the page moves and stops when it stops: nothing is left to catch up with.
      const gap = target - smooth;
      if (smooth < 0 || calm.matches || Math.abs(gap) > JUMP) smooth = target;
      else smooth += gap * (1 - Math.exp(-FOLLOW * step));
      if (Math.abs(target - smooth) < 0.00004) smooth = target;
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // With reduced motion a "step" is long enough for every movement to have finished.
      const took = now - before;
      if (stage && isSoon(took, now)) return;
      const step = calm.matches ? 10 : Math.min(0.05, took / 1000);
      before = now;
      const target = progress();
      if (target !== smooth) moved = now;
      follow(target, step);
      setCaption(captionAt(smooth));
      if (!stage) setPicture(pictureAt(smooth));
      paint(now, step, took);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || calm.matches) return;
      aim[0] = (event.clientX / window.innerWidth) * 2 - 1;
      aim[1] = (event.clientY / window.innerHeight) * 2 - 1;
    };

    frame = requestAnimationFrame(tick);
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove);
    const begin = async () => {
      await pageLoaded();
      if (gone) return;
      if (tooWeak || !canDraw()) throw new Error('no graphics card that can');
      const { createStage } = await import('./stage');
      const made = await createStage(surface, phone);
      // While the picture is still up, a few drawings out of sight say what this device can do.
      const best = await audition((at) => {
        fit(made, at);
        return made.rehearse(progress());
      }, levels);
      tooWeak = best === null;
      if (gone || best === null) {
        made.dispose();
        if (gone) return;
        throw new Error('the graphics card is too slow');
      }
      stage = made;
      scene.current = made;
      // Only phones get back what they gave up: they are the ones that heat up and cool down.
      const start = Math.min(Math.max(known.level, best), levels.length - 1);
      known = pace = new Pace(start, levels, phone ? known.limit : Infinity);
      resize();
      setState('ready');
    };
    // Whoever leaves and comes straight back finds the same canvas: one scene at a time on it.
    loading.current = loading.current.then(begin).catch((error: unknown) => {
      console.warn('The walk is shown as pictures:', error);
      if (!gone) setState('still');
    });
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      leave();
      setState('loading');
    };
  }, [update, updateMotto]);

  /** Goes to the view over all the places, with this one lit. */
  const show = (name: string) => {
    scene.current?.hover(name);
    if (name) view.current?.scrollIntoView({ behavior: 'instant' });
  };
  const shown = (index: number) =>
    cn(CAPTION, caption === index ? 'opacity-100' : 'invisible translate-y-6 opacity-0');

  return (
    <section
      ref={section}
      aria-labelledby="hero-title"
      data-ready={state !== 'loading'}
      data-state={state}
      className="relative -mt-[89px] bg-[#0b1136] xl:-mt-[107px]"
      style={{ height: `calc(${LONG}svh + 100lvh)` }}
    >
      {/* As high as a phone without its address bar. What is read or pressed moves with that bar. */}
      <div className="sticky top-0 h-lvh overflow-hidden">
        <Stills at={picture} ahead={state === 'still'} />
        <canvas
          ref={canvas}
          role="img"
          aria-label="A sea of painted clouds at night. Below them John, a boy in a red scarf, climbs a path up a hill, with the places he dreams of drawn in chalk among the stars. As he climbs he grows up, day comes, and the drawings turn into real, painted places. At the top, an old man with a cane, he looks down at sunset on every place he has been. Over them a brush writes in the sky: Aeron makes dreams come true. A small plane flies round the words."
          className={cn(
            'absolute inset-0 size-full transition-opacity duration-1000 motion-reduce:transition-none',
            state !== 'ready' && 'invisible opacity-0',
          )}
        />
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 bg-[radial-gradient(90%_80%_at_0%_100%,rgb(5_22_48/0.72),rgb(5_22_48/0.34)_40%,transparent_66%)] transition-opacity duration-700',
            caption < 1 && 'opacity-0',
          )}
        />

        <section
          aria-label="Where aeron flies"
          data-ready={state !== 'loading'}
          className="contents"
        >
          <PlacePicker onShow={show} />
          {state === 'still' ? caption === 3 && <PlaceList /> : markers}
        </section>
        {state !== 'still' && motto}

        <div className="pointer-events-none relative z-[1001] mx-auto h-dvh max-w-[1440px] transition-[height] duration-300 motion-reduce:transition-none">
          <div
            className={cn(
              shown(0),
              'inset-x-5 bottom-[13svh] mx-auto flex max-w-[1000px] flex-col items-center text-center xl:left-5',
            )}
          >
            <h1
              id="hero-title"
              className={cn(TITLE, 'text-[clamp(2.9rem,7vw,108px)] leading-[0.98]')}
            >
              Every journey starts with a dream.
            </h1>
            <p className={cn(TEXT, 'flex flex-col items-center gap-2')}>
              Scroll to fall into it
              <span aria-hidden="true" className="animate-bounce motion-reduce:animate-none">
                ↓
              </span>
            </p>
          </div>
          <div className={shown(1)}>
            <h2 className={TITLE}>
              His name is John. <br />
              He drew the <span className="whitespace-nowrap">whole world.</span>
            </h2>
            <p className={TEXT}>He had not seen any of it yet.</p>
          </div>
          <div className={shown(2)}>
            <h2 className={TITLE}>Then, one day, John just went.</h2>
            <p className={TEXT}>
              Trip by trip, his drawings became real. Click one to see its flights.
            </p>
          </div>
          <div className={shown(3)}>
            <h2 className={TITLE}>Look how far John went.</h2>
            <p className={TEXT}>Every dream he drew became a place he traveled to with Aeron.</p>
            <a href="#search" className={`${BUTTON} mt-6`}>
              Plan my trip
            </a>
          </div>
          <div
            className={cn(
              shown(4),
              'inset-x-5 bottom-[max(5svh,104px)] mx-auto flex max-w-none flex-col items-center text-center md:bottom-[150px] xl:left-5',
            )}
          >
            <h2 className="sr-only">Aeron makes dreams come true.</h2>
            <a href="#search" className={BUTTON}>
              Book a ticket
            </a>
          </div>
          <a
            href="#search"
            className={cn(
              'pointer-events-auto absolute right-5 bottom-6 rounded-full px-3 py-2 text-sm font-semibold text-white underline underline-offset-4 [text-shadow:0_1px_10px_rgb(8_10_44/0.9)] focus-visible:outline-white md:right-10',
              caption >= 3 && 'invisible',
            )}
          >
            Skip to search
          </a>
        </div>
      </div>
      {/* A link to #destinations lands on the view from the top. */}
      <span
        ref={view}
        id="destinations"
        className="absolute left-0"
        style={{ top: `${LONG * (1 - ENDING)}svh` }}
      />
    </section>
  );
}
