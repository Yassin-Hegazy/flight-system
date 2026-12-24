import type { AirportRecord } from './catalog.repository';

/** Letters that stay whole when accents are taken off (Łódź, Tromsø, Diyarbakır). */
const LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ı: 'i', æ: 'ae' };

/**
 * A name as people type it: lower case, without accents or apostrophes, and one space between
 * words. "Xi'an" is xian, "Dubai(Jebel Ali)" is dubai jebel ali. The SQL twin is `folded()` in
 * pg-catalog.repository.ts.
 */
export function foldName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’‘ʻ"]/g, '')
    .toLowerCase()
    .replace(/[øłđıæ]/g, (letter) => LETTERS[letter])
    .replace(/[\s().,/–-]+/g, ' ')
    .trim();
}

/** The city alone. Some carry their district: "Sydney (Mascot)", "London, Essex". */
export const mainCity = (city: string): string => city.split(/[(,]/)[0].trim();

/** From this rank on, the busiest airport no longer goes first: too many airports match. */
export const LAST_CITY_RANK = 3;

/**
 * How well an airport answers a folded query, 0 being best, or null when it does not match: its
 * code, its city, a city starting with the text, a word in the city, the start of the code or of a
 * word in the airport's name, and the text anywhere.
 */
export function matchRank(airport: AirportRecord, query: string): number | null {
  const code = airport.code.toLowerCase();
  const main = foldName(mainCity(airport.city));
  const city = foldName(airport.city);
  const name = foldName(airport.name);
  if (code === query) return 0;
  if (main === query) return 1;
  if (main.startsWith(query)) return 2;
  if (` ${city}`.includes(` ${query}`)) return LAST_CITY_RANK;
  if (code.startsWith(query) || ` ${name}`.includes(` ${query}`)) return 4;
  return city.includes(query) || name.includes(query) ? 5 : null;
}
