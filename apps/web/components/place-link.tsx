import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { type Destination, searchHref } from './walk/destinations';

interface PlaceLinkProps {
  place: Destination;
  /** The painting's shape and height. */
  className: string;
  sizes: string;
  /** Already in view when the page opens. */
  eager?: boolean;
}

/** One painted place of the walk with its city in handwriting; it opens the search for its flights. */
export function PlaceLink({ place, className, sizes, eager }: PlaceLinkProps) {
  return (
    <Link
      href={searchHref(place)}
      aria-label={`See flights to ${place.city}, ${place.country}: ${place.landmark}`}
      className="group block rounded-card"
    >
      <span className={cn('relative block overflow-hidden', className)}>
        <Image
          src={`/paint/places/${place.name}.webp`}
          alt=""
          fill
          loading={eager ? 'eager' : 'lazy'}
          sizes={sizes}
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transform-none"
        />
      </span>
      <span className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 px-2">
        <span className="font-hand text-[38px] leading-none">{place.city}</span>
        <span className="text-base text-ink-soft underline-offset-4 group-hover:underline">
          {place.landmark}, {place.country}
        </span>
      </span>
    </Link>
  );
}
