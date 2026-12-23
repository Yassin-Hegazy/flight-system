'use client';

import Link from 'next/link';
import { type KeyboardEvent, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { DESTINATIONS, searchHref } from './destinations';

const ARROWS: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};
const ROUND =
  'grid size-9 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30 focus-visible:outline-white';

/**
 * The places as buttons, for the keyboard and for screen readers. It is out of sight until it is
 * reached; whoever points at the picture has the pins on the places themselves.
 */
export function PlacePicker({ onShow }: { onShow: (name: string) => void }) {
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const { city, country } = DESTINATIONS[active];

  const choose = (index: number) => {
    const next = (index + DESTINATIONS.length) % DESTINATIONS.length;
    setActive(next);
    onShow(DESTINATIONS[next].name);
    return next;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const by = ARROWS[event.key];
    if (!by) return;
    event.preventDefault();
    buttons.current[choose(active + by)]?.focus({ preventScroll: true });
  };

  return (
    <div
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onShow('');
      }}
      className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:inset-x-5 focus-within:top-24 focus-within:z-[1003] focus-within:mx-auto focus-within:max-w-[860px] focus-within:rounded-3xl focus-within:bg-[#1d2142]/95 focus-within:p-4"
    >
      <p role="status" className="sr-only">
        Now showing {city}, {country}
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Previous destination"
          onClick={() => choose(active - 1)}
          className={ROUND}
        >
          <span aria-hidden="true">←</span>
        </button>
        <div
          role="group"
          aria-label="Places"
          onKeyDown={onKeyDown}
          className="flex flex-1 flex-wrap justify-center gap-1.5"
        >
          {DESTINATIONS.map((each, index) => (
            <button
              key={each.name}
              ref={(element) => {
                buttons.current[index] = element;
              }}
              type="button"
              aria-current={index === active ? 'true' : undefined}
              tabIndex={index === active ? 0 : -1}
              onClick={() => choose(index)}
              className={cn(
                'cursor-pointer rounded-full px-3 py-1.5 text-[13px] font-semibold focus-visible:outline-white',
                index === active ? 'bg-white text-[#1d2142]' : 'text-white hover:bg-white/15',
              )}
            >
              {each.city}, {each.country}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Next destination"
          onClick={() => choose(active + 1)}
          className={ROUND}
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <Link
        href={searchHref(DESTINATIONS[active])}
        className="mx-auto mt-3 flex h-11 w-fit items-center rounded-full bg-[#d8281f] px-6 text-sm font-bold text-white hover:bg-[#b51d15] focus-visible:outline-white"
      >
        See flights to {city}
      </Link>
    </div>
  );
}
