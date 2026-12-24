'use client';

import Link from 'next/link';
import { useCallback, useRef } from 'react';
import type { Spot } from './stage';
import { type Destination, DESTINATIONS, searchHref } from './destinations';

/** How long a place shows its name after it has been painted, before only the pin is left. */
const FRESH_MS = 4500;
const EDGE = 8;

interface Tag {
  x: number;
  y: number;
  w: number;
  h: number;
}
const apart = (a: Tag, b: Tag) =>
  Math.abs(a.x - b.x) > (a.w + b.w) / 2 + EDGE || Math.abs(a.y - b.y) > (a.h + b.h) / 2 + EDGE;

/** Moves a tag up until it covers none of the tags already hung. */
function hang(tag: Tag, hung: Tag[]) {
  for (let tries = 0; tries < 14; tries += 1) {
    const other = hung.find((each) => !apart(tag, each));
    if (!other) break;
    tag.y = other.y - (other.h + tag.h) / 2 - EDGE - 0.5;
  }
  hung.push(tag);
}

const pinOf = (place: string) => DESTINATIONS.find(({ name }) => name === place)?.pin ?? 0.5;
const sizeOf = (link: HTMLElement, open: boolean) => {
  const label = link.lastElementChild as HTMLElement;
  return open ? [label.offsetWidth, label.offsetHeight] : [22, 22];
};
const write = (link: HTMLElement, values: Record<string, number>) => {
  for (const [name, value] of Object.entries(values))
    link.style.setProperty(`--${name}`, `${value.toFixed(1)}px`);
};

const name = (trip: Destination) =>
  `See flights to ${trip.city}, ${trip.country}: ${trip.landmark}`;

/** The same links as a plain list, where the scene itself cannot be drawn. */
export function PlaceList() {
  return (
    <div className="absolute inset-x-5 top-28 z-[1002] flex max-w-[1000px] flex-wrap gap-2 md:inset-x-10">
      {DESTINATIONS.map((trip) => (
        <Link
          key={trip.name}
          href={searchHref(trip)}
          aria-label={name(trip)}
          className="rounded-full bg-[#fff6e6] px-4 py-2 text-sm font-semibold text-[#1d2142] hover:bg-[#d8281f] hover:text-white focus-visible:outline-white"
        >
          {trip.landmark}, {trip.city}
        </Link>
      ))}
    </div>
  );
}

/** A pin on every finished place. The place itself can be clicked too. */
export function useMarkers(hover: (name: string) => void) {
  const links = useRef(new Map<string, HTMLAnchorElement>());
  const born = useRef(new Map<string, number>());
  const held = useRef(new Map<string, number>());

  /** Called with every frame; writes straight to the elements, so React has nothing to do. */
  const update = useCallback((spots: Spot[], named: boolean, wide: number, high: number) => {
    const hung: Tag[] = [];
    const now = performance.now();
    const isFresh = (place: string) => {
      const since = born.current.get(place) ?? now;
      born.current.set(place, since);
      return now - since < FRESH_MS;
    };
    for (const spot of [...spots].sort((a, b) => a.far - b.far)) {
      const link = links.current.get(spot.name);
      if (!link) continue;
      const [left, right] = [Math.max(spot.left, 0), Math.min(spot.right, 1)];
      const middle = (left + (right - left) * pinOf(spot.name)) * wide;
      link.hidden = !(spot.shown && spot.top < 0.9 && (right - left) * wide > 24);
      if (link.hidden) {
        held.current.delete(spot.name);
        continue;
      }
      const open = [named, isFresh(spot.name), link.matches(':hover, :focus-visible')].some(
        Boolean,
      );
      link.dataset.open = String(open);
      const [w, h] = sizeOf(link, open);
      const top = Math.max(spot.top * high, 100);
      const tag = {
        x: Math.min(Math.max(middle, w / 2 + EDGE), wide - w / 2 - EDGE),
        y: Math.max(top - h / 2 - 12, 96 + h / 2),
        w,
        h,
      };
      hang(tag, hung);
      const before = held.current.get(spot.name) ?? tag.y - top;
      const lift = before + (tag.y - top - before) * 0.16;
      held.current.set(spot.name, lift);
      write(link, {
        x: tag.x,
        y: top + lift,
        pin: middle,
        top,
        stem: Math.max(0, -lift - h / 2),
        w: Math.max(30, (right - left) * wide * 0.8),
        h: Math.max(30, Math.min(spot.bottom * high, high) - top),
      });
      link.style.zIndex = String(1000 - Math.round(spot.far));
    }
  }, []);

  const node = (
    <div className="absolute inset-0 overflow-hidden">
      {DESTINATIONS.map((trip) => (
        <Link
          key={trip.name}
          ref={(element) => {
            if (element) links.current.set(trip.name, element);
            else links.current.delete(trip.name);
          }}
          hidden
          href={searchHref(trip)}
          aria-label={name(trip)}
          onPointerEnter={() => hover(trip.name)}
          onPointerLeave={() => hover('')}
          onFocus={() => hover(trip.name)}
          onBlur={() => hover('')}
          className="group absolute top-0 left-0 outline-none"
        >
          <span className="absolute h-(--h) w-(--w) translate-x-[calc(var(--pin)-50%)] translate-y-(--top)" />
          <span className="absolute h-(--stem) w-[2px] translate-x-[calc(var(--pin)-1px)] translate-y-[calc(var(--top)-100%)] bg-[#fff6e6]/90" />
          <span className="absolute flex translate-x-[calc(var(--x)-50%)] translate-y-[calc(var(--y)-50%)] items-center gap-2 rounded-full bg-[#fff6e6] p-[5px] whitespace-nowrap text-[#1d2142] shadow-[0_4px_16px_rgb(20_14_50/0.35)] transition-colors group-hover:bg-[#d8281f] group-hover:text-white group-focus-visible:bg-[#d8281f] group-focus-visible:text-white group-focus-visible:ring-3 group-focus-visible:ring-white group-data-[open=true]:pr-3">
            <span
              aria-hidden="true"
              className="grid size-3 place-items-center rounded-full bg-[#d8281f] group-hover:bg-white group-focus-visible:bg-white"
            />
            <span className="hidden flex-col group-data-[open=true]:flex">
              <span className="font-story text-[14px] leading-[1.1] font-semibold">
                {trip.landmark}
              </span>
              <span className="hidden text-[11px] leading-[1.25] font-medium opacity-80 sm:block">
                {trip.city}, {trip.country}
              </span>
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
  return { node, update };
}
