import type { Metadata } from 'next';
import { PAGE_WIDE } from '@/components/page-parts';
import { PlaceLink } from '@/components/place-link';
import { Sky } from '@/components/sky';
import { DESTINATIONS } from '@/components/walk/destinations';
import { cn } from '@/lib/utils';
import { AnotherCity } from './another-city';

export const metadata: Metadata = { title: 'Destinations · Aeron' };

/**
 * The order of his book: the boy's first drawings, then the man's, then the old man's. Rows of two
 * large ones and of three.
 */
const ORDER = [
  'eiffel',
  'colosseum',
  'pyramids',
  'greatwall',
  'torii',
  'palms',
  'bigben',
  'pisa',
  'taj',
  'burj',
  'liberty',
  'goldengate',
  'opera',
];
const LARGE = new Set(['eiffel', 'colosseum', 'taj', 'burj']);
const PLACES = ORDER.map((name) => DESTINATIONS.find((place) => place.name === name)).filter(
  (place) => place !== undefined,
);

/** The thirteen places of the walk, drawn as you reach them, each a link to its flights. */
export default function DestinationsPage() {
  return (
    // The hand may reach past the page's edge; the page does not scroll sideways for it.
    <main className="flex-1 overflow-x-clip">
      <Sky
        hour="valley"
        title="Where do you want to go?"
        hint="Thirteen places from John's sketchbook, dreamed of since he was a child. Pick one to see its flights."
      />
      <div className={cn(PAGE_WIDE, 'gap-20')}>
        <ul
          aria-label="Places"
          className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-6 lg:gap-y-16"
        >
          {PLACES.map((place, index) => (
            <li
              key={place.name}
              className={LARGE.has(place.name) ? 'lg:col-span-3' : 'lg:col-span-2'}
            >
              <PlaceLink
                place={place}
                sizes={
                  LARGE.has(place.name)
                    ? '(min-width: 1440px) 630px, (min-width: 640px) 50vw, 100vw'
                    : '(min-width: 1440px) 410px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw'
                }
                eager={index < 2}
                drawn
              />
            </li>
          ))}
        </ul>
        <AnotherCity />
      </div>
    </main>
  );
}
