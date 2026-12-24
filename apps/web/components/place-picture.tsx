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

/** The place an airport belongs to, if the walk goes there. */
export const placeOf = (code: string | null | undefined) =>
  DESTINATIONS.find((place) => place.code === (SAME_CITY[code ?? ''] ?? code));

interface PlacePictureProps {
  code: string | null | undefined;
  sizes?: string;
  /** Cut out of its paper, for a small picture inside a drawn box. */
  cutOut?: boolean;
  className?: string;
}

/** His drawing of the city an airport serves; nothing for a city the walk does not visit. */
export function PlacePicture({ code, sizes = '320px', cutOut, className }: PlacePictureProps) {
  const place = placeOf(code);
  if (!place) return null;
  return (
    <figure className={cn('print:hidden', className)}>
      <Image
        src={`/sketch/places/${cutOut ? 'small/' : ''}${place.name}.webp`}
        alt={`A drawing of ${place.city}: ${place.landmark}`}
        width={cutOut ? 480 : 1400}
        height={cutOut ? 360 : 1050}
        sizes={sizes}
        className="h-auto w-full"
      />
    </figure>
  );
}
