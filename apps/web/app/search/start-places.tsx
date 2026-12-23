import Link from 'next/link';
import { PlaceLink } from '@/components/place-link';
import { HEADING } from '@/components/ui';
import { DESTINATIONS } from '@/components/walk/destinations';

/** Four that Cairo flies to directly, so the search opens with both ends filled in. */
const START = ['eiffel', 'colosseum', 'burj', 'bigben'];
const PLACES = DESTINATIONS.filter((place) => START.includes(place.name));

/** Under an empty search: a few places to begin from. */
export function StartPlaces() {
  return (
    <section aria-labelledby="start-places" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="start-places" className={HEADING}>
          Or start from a place
        </h2>
        <Link
          href="/destinations"
          className="text-base font-semibold underline decoration-scarf decoration-2 underline-offset-4 hover:text-scarf-deep"
        >
          All thirteen places
        </Link>
      </div>
      <ul className="grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {PLACES.map((place, index) => (
          <li key={place.name}>
            <PlaceLink
              place={place}
              className={`aspect-[4/3] ${index % 2 ? 'painted-patch-2' : 'painted-patch'}`}
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
