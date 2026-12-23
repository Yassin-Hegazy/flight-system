import Image from 'next/image';
import { cn } from '@/lib/utils';
import { DESTINATIONS } from './walk/destinations';

/** Other airports of the same cities. */
const SAME_CITY: Record<string, string> = {
  ORY: 'CDG',
  CIA: 'FCO',
  PKX: 'PEK',
  NRT: 'HND',
  LGW: 'LHR',
  STN: 'LHR',
  LTN: 'LHR',
  LCY: 'LHR',
  DWC: 'DXB',
  EWR: 'JFK',
  LGA: 'JFK',
  SPX: 'CAI',
};

/** The painted place an airport belongs to, if the walk goes there. */
export const placeOf = (code: string | null | undefined) =>
  DESTINATIONS.find((place) => place.code === (SAME_CITY[code ?? ''] ?? code));

interface PlacePictureProps {
  code: string | null | undefined;
  sizes?: string;
  className?: string;
}

/** The painting of the city an airport serves; nothing for a city the walk does not visit. */
export function PlacePicture({ code, sizes = '320px', className }: PlacePictureProps) {
  const place = placeOf(code);
  if (!place) return null;
  return (
    <figure className={cn('print:hidden', className)}>
      <div className="painted-patch relative aspect-[4/3]">
        <Image
          src={`/paint/places/${place.name}.webp`}
          alt={`A painting of ${place.city}: ${place.landmark}`}
          fill
          sizes={sizes}
          className="object-cover"
        />
      </div>
    </figure>
  );
}
