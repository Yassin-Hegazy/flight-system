// People type cities; the API takes airport codes. This file is the way from one to the other.
import { queryOptions } from '@tanstack/react-query';
import { type AirportSuggestion, suggestAirports } from './search-api';

/** The API answers from two letters on. */
const MIN_LETTERS = 2;

/** Lower case and without accents, so "sao paulo" is São Paulo. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** The city alone. Some carry their district: "Sydney (Mascot)", "London, Essex". */
export const cityName = (city: string) => city.split(/[(,]/)[0].trim();

/** What the field shows for an airport: "Paris (CDG)". */
export const airportLabel = ({ city, code }: AirportSuggestion) => `${cityName(city)} (${code})`;

/** The code in a label, or undefined for a text somebody is still typing. */
export const labelledCode = (text: string) => /\(([A-Z]{3})\)$/.exec(text.trim())?.[1];

/** What is looked up for a text. A label being corrected is looked up by its city. */
const queryOf = (text: string) => fold(text.replace(/\(.*$/, ''));

/** Whether a text has airports to choose from: long enough, and not an airport already. */
export const isLookedUp = (text: string) =>
  queryOf(text).length >= MIN_LETTERS && !labelledCode(text);

/** The airports for a text, best match first. */
export function airportsLike(text: string) {
  const query = queryOf(text);
  return queryOptions({
    queryKey: ['airport-suggestions', query],
    queryFn: () => (query.length >= MIN_LETTERS ? suggestAirports(query) : []),
    enabled: isLookedUp(text),
    staleTime: 5 * 60_000,
    // A traveler is waiting: without an answer, a typed code is used as it is.
    retry: false,
  });
}

/**
 * The airport a text means, if only one can be meant: its code, its city (the busiest airport comes
 * first), or the only match there is. "San" is San Diego's code but also how San Francisco begins,
 * so it is nobody's until it is written as a code: SAN.
 */
export function pickAirport(
  text: string,
  found: readonly AirportSuggestion[],
): AirportSuggestion | undefined {
  const typed = fold(text);
  const byCode = found.find(({ code }) => fold(code) === typed);
  const begins = ({ city }: AirportSuggestion) => fold(city).startsWith(`${typed} `);
  if (byCode && (byCode.code === text.trim() || !found.some(begins))) return byCode;
  const byCity = found.find(({ city }) => fold(cityName(city)) === typed);
  return byCity ?? (found.length === 1 ? found[0] : undefined);
}
