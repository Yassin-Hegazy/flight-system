'use client';

import { type PointerEvent, type RefObject, useCallback, useRef, useState } from 'react';
import type { Spot, Stage } from './stage';

/** Half the width of the plane's label and a little air, in pixels. */
const HALF_LABEL = 78;
/** Pixels the pointer may move and still count as a press. */
const PRESS = 6;

const boxOf = (parts: Spot[]) => ({
  left: Math.min(...parts.map((part) => part.left)),
  top: Math.min(...parts.map((part) => part.top)),
  right: Math.max(...parts.map((part) => part.right)),
  bottom: Math.max(...parts.map((part) => part.bottom)),
});

/**
 * The words in the sky and the plane round them can be pressed: both lead to the search. The plane
 * can also be taken and flown by hand.
 */
export function useMotto(scene: RefObject<Stage | null>) {
  const words = useRef<HTMLAnchorElement>(null);
  const plane = useRef<HTMLAnchorElement>(null);
  /** Where the plane was taken, and whether it has been moved since. */
  const taken = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [flown, setFlown] = useState(false);

  /** Called with every frame, like the markers of the places. */
  const update = useCallback((spots: Spot[]) => {
    for (const [name, link] of [
      ['motto', words.current],
      ['plane', plane.current],
    ] as const) {
      if (!link) continue;
      const parts = spots.filter((spot) => spot.name === name);
      const mine = name === 'plane' && taken.current !== null;
      link.hidden = !mine && !parts.every(({ shown }) => shown);
      if (link.hidden) continue;
      const { left, top, right, bottom } = boxOf(parts);
      link.style.left = `${left * 100}%`;
      link.style.top = `${top * 100}%`;
      link.style.width = `${(right - left) * 100}%`;
      link.style.height = `${(bottom - top) * 100}%`;
      // The label stays on the screen when the plane swings past its edge.
      const wide = window.innerWidth;
      const middle = ((left + right) / 2) * wide;
      const inside = Math.min(Math.max(middle, HALF_LABEL), wide - HALF_LABEL);
      link.style.setProperty('--slide', `${(inside - middle).toFixed(1)}px`);
    }
  }, []);

  const over = {
    onPointerEnter: () => scene.current?.hover('motto'),
    onPointerLeave: () => scene.current?.hover(''),
  };
  const onPointerDown = (event: PointerEvent<HTMLAnchorElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    taken.current = { x: event.clientX, y: event.clientY, moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLAnchorElement>) => {
    const from = taken.current;
    if (!from) return;
    from.moved ||= Math.hypot(event.clientX - from.x, event.clientY - from.y) > PRESS;
    if (!from.moved) return;
    const box = (event.currentTarget.offsetParent ?? document.body).getBoundingClientRect();
    scene.current?.hold([
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    ]);
  };
  const letGo = () => {
    scene.current?.hold(null);
    if (taken.current?.moved) setFlown(true);
    // The click that ends a flight comes after this, and must not open the search.
    setTimeout(() => (taken.current = null));
  };

  // The button under the words says the same to the keyboard and to screen readers. Only the two
  // links take the pointer: this lies over the places, and they are pressed through it.
  const node = (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1001] overflow-hidden"
    >
      <a
        ref={words}
        hidden
        tabIndex={-1}
        href="#search"
        className="pointer-events-auto absolute block"
        {...over}
      />
      <a
        ref={plane}
        hidden
        tabIndex={-1}
        href="#search"
        draggable={false}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onDragStart={(event) => event.preventDefault()}
        onClick={(event) => {
          if (taken.current?.moved) event.preventDefault();
        }}
        className="group pointer-events-auto absolute block min-h-11 min-w-11 cursor-grab touch-none select-none active:cursor-grabbing"
      >
        <span className="absolute bottom-full left-[calc(50%+var(--slide,0px))] mb-2 -translate-x-1/2 rounded-full bg-[#fff6e6] px-3 py-1 text-[13px] font-semibold whitespace-nowrap text-[#1d2142] shadow-[0_4px_16px_rgb(20_14_50/0.35)] transition-colors group-hover:bg-[#d8281f] group-hover:text-white">
          {flown ? 'Book a ticket' : 'Drag me, or book'}
        </span>
      </a>
    </div>
  );
  return { node, update };
}
