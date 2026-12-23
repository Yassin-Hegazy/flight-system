import type { Metadata } from 'next';
import { PAGE_WIDE } from '@/components/page-parts';
import { PlaceLink } from '@/components/place-link';
import { Sky } from '@/components/sky';
import { DESTINATIONS } from '@/components/walk/destinations';
import { cn } from '@/lib/utils';
import { AnotherCity } from './another-city';

export const metadata: Metadata = { title: 'Destinations · Aeron' };

/** How wide each picture hangs, of 12 columns: rows of two and of three, never the same twice in a row. */
const WIDTHS = [7, 5, 4, 4, 4, 5, 7, 4, 4, 4, 4, 4, 4];
const COLUMNS: Record<number, string> = {
  4: 'lg:col-span-4',
  5: 'lg:col-span-5',
  7: 'lg:col-span-7',
};
/** One height along a row, whatever the widths; a different brush for the small ones. */
const HEIGHTS: Record<number, string> = {
  4: 'painted-patch-2 lg:h-[clamp(240px,24vw,350px)]',
  5: 'painted-patch lg:h-[clamp(300px,31vw,460px)]',
  7: 'painted-patch lg:h-[clamp(300px,31vw,460px)]',
};
/** The order they hang in: no two of the same hour side by side. */
const ORDER = [
  'torii',
  'eiffel',
  'colosseum',
  'burj',
  'opera',
  'liberty',
  'goldengate',
  'bigben',
  'pyramids',
  'greatwall',
  'taj',
  'pisa',
  'palms',
];
const PLACES = ORDER.map((name) => DESTINATIONS.find((place) => place.name === name)).filter(
  (place) => place !== undefined,
);

/** The thirteen places of the walk, painted, each a link to its flights; and a way to any other city. */
export default function DestinationsPage() {
  return (
    <main className="flex-1">
      <Sky
        hour="valley"
        title="Where do you want to go?"
        hint="Thirteen places he drew as a boy. Pick one to see its flights."
        className="min-h-[430px] md:min-h-[620px]"
      />
      <div className={cn(PAGE_WIDE, 'gap-20')}>
        <ul
          aria-label="Places"
          className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-12 lg:gap-y-16"
        >
          {PLACES.map((place, index) => (
            <li key={place.name} className={COLUMNS[WIDTHS[index]]}>
              <PlaceLink
                place={place}
                className={cn('aspect-[4/3] lg:aspect-auto', HEIGHTS[WIDTHS[index]])}
                sizes="(min-width: 640px) 50vw, 100vw"
                eager={index < 2}
              />
            </li>
          ))}
        </ul>
        <AnotherCity />
      </div>
    </main>
  );
}
