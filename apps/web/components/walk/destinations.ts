// The places of the walk: what each is called, and the search it opens.

export interface Destination {
  /** The model in the scene. */
  name: string;
  /** What the picture shows. */
  landmark: string;
  city: string;
  country: string;
  /** The airport the search opens with. */
  code: string;
  /** Where on it the pin goes, from its left (0) to its right (1), when not the middle. */
  pin?: number;
}

const place = (
  name: string,
  landmark: string,
  city: string,
  country: string,
  code: string,
): Destination => ({ name, landmark, city, country, code });

export const DESTINATIONS: Destination[] = [
  place('pyramids', 'Pyramids', 'Giza', 'Egypt', 'CAI'),
  place('colosseum', 'Colosseum', 'Rome', 'Italy', 'FCO'),
  place('eiffel', 'Eiffel Tower', 'Paris', 'France', 'CDG'),
  { ...place('greatwall', 'Great Wall', 'Beijing', 'China', 'PEK'), pin: 0.2 },
  place('torii', 'Red gates', 'Tokyo', 'Japan', 'HND'),
  place('palms', 'Palm trees', 'Los Angeles', 'USA', 'LAX'),
  place('bigben', 'Big Ben', 'London', 'England', 'LHR'),
  place('pisa', 'Leaning Tower', 'Pisa', 'Italy', 'PSA'),
  place('taj', 'Taj Mahal', 'Agra', 'India', 'DEL'),
  place('burj', 'Burj Khalifa', 'Dubai', 'UAE', 'DXB'),
  place('liberty', 'Statue of Liberty', 'New York', 'USA', 'JFK'),
  place('goldengate', 'Golden Gate', 'San Francisco', 'USA', 'SFO'),
  place('opera', 'Opera House', 'Sydney', 'Australia', 'SYD'),
];

/** The airline's home airport. Every other place has flights from it: scripts/seed-places.mjs. */
const HOME = 'CAI';

/** The search for a place, from home; the traveler can change that. Home itself is only where to. */
export const searchHref = ({ code }: Destination) =>
  code === HOME ? `/search?destination=${code}` : `/search?origin=${HOME}&destination=${code}`;
