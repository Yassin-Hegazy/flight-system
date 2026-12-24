import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Drawn } from './drawing/drawn';
import { type Destination, searchHref } from './walk/destinations';

interface PlaceLinkProps {
  place: Destination;
  sizes: string;
  /** Already in view when the page opens. */
  eager?: boolean;
  /** His hand draws it when it is reached. */
  drawn?: boolean;
  className?: string;
}

/** One place of the walk, straight onto the paper, with its city in handwriting; it opens the search. */
export function PlaceLink({ place, sizes, eager, drawn, className }: PlaceLinkProps) {
  const picture = (
    <Image
      src={`/sketch/places/${place.name}.webp`}
      alt=""
      width={1400}
      height={1050}
      loading={eager ? 'eager' : 'lazy'}
      sizes={sizes}
      className="h-auto w-full"
    />
  );
  return (
    <Link
      href={searchHref(place)}
      aria-label={`See flights to ${place.city}, ${place.country}: ${place.landmark}`}
      className={cn('group block rounded-card', className)}
    >
      <span className="block transition-transform duration-300 ease-out group-hover:-rotate-1 motion-reduce:transform-none">
        {drawn ? (
          <Drawn
            name={place.name}
            manner={{
              score: `/sketch/places/${place.name}.json`,
              seconds: 4.6,
              from: 0.62,
              hand: 0.6,
            }}
          >
            {picture}
          </Drawn>
        ) : (
          picture
        )}
      </span>
      <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 px-2">
        <span className="font-hand text-[42px] leading-none">{place.city}</span>
        <span className="text-lg text-ink-soft">
          {place.landmark}, {place.country}
        </span>
      </span>
    </Link>
  );
}
