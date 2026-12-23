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
  /** Set when the schedule flies there directly from Cairo, so the search can start there. */
  fromCairo: boolean;
  /** Where on it the pin goes, from its left (0) to its right (1), when not the middle. */
  pin?: number;
}

const place = (
  name: string,
  landmark: string,
  city: string,
  country: string,
  code: string,
  fromCairo: boolean,
): Destination => ({ name, landmark, city, country, code, fromCairo });

// Search is for direct flights; the places reached from other hubs fill in only where to.
export const DESTINATIONS: Destination[] = [
  place('pyramids', 'Pyramids', 'Giza', 'Egypt', 'CAI', false),
  place('colosseum', 'Colosseum', 'Rome', 'Italy', 'FCO', true),
  place('eiffel', 'Eiffel Tower', 'Paris', 'France', 'CDG', true),
  { ...place('greatwall', 'Great Wall', 'Beijing', 'China', 'PEK', true), pin: 0.2 },
  place('torii', 'Red gates', 'Tokyo', 'Japan', 'HND', false),
  place('palms', 'Palm trees', 'Los Angeles', 'USA', 'LAX', false),
  place('bigben', 'Big Ben', 'London', 'England', 'LHR', true),
  place('pisa', 'Leaning Tower', 'Pisa', 'Italy', 'PSA', false),
  place('taj', 'Taj Mahal', 'Agra', 'India', 'DEL', true),
  place('burj', 'Burj Khalifa', 'Dubai', 'UAE', 'DXB', true),
  place('liberty', 'Statue of Liberty', 'New York', 'USA', 'JFK', false),
  place('goldengate', 'Golden Gate', 'San Francisco', 'USA', 'SFO', false),
  place('opera', 'Opera House', 'Sydney', 'Australia', 'SYD', false),
];

export const searchHref = ({ code, fromCairo }: Destination) =>
  fromCairo ? `/search?origin=CAI&destination=${code}` : `/search?destination=${code}`;
