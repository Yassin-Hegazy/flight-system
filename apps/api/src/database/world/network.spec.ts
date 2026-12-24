import { describe, expect, it } from 'vitest';
import { isValidTimeZone, localDateOf } from '../../shared/time';
import { AIRLINES as REFERENCE_AIRLINES } from '../migrations/1794029666726-SeedCatalogReferenceData';
import { WORLD_AIRLINES } from '../migrations/1795046400000-SeedWorldAirlines';
import { WORLD_AIRPORTS } from './airports';
import {
  HUBS,
  SPOKE_ROTATIONS,
  TRUNK_FREQUENCY,
  TRUNK_MAX_KM,
  WORLD_DAYS,
  buildWorldFlights,
  type WorldFlight,
} from './network';

// A fixed "now": the schedule is built relative to it, so these tests never depend on the date.
const NOW = new Date('2026-11-14T09:30:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

const zoneOf = new Map(WORLD_AIRPORTS.map(([code, , , , timezone]) => [code, timezone]));
const formatters = new Map<string, Intl.DateTimeFormat>();
/** localDateOf with one formatter per zone: 50,000 localDateOf calls are slow. */
function localDate(instant: Date, timeZone: string): string {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }));
  }
  return formatters.get(timeZone)!.format(instant);
}
const countryOf = new Map(WORLD_AIRPORTS.map(([code, , , country]) => [code, country]));
const placeOf = new Map(
  WORLD_AIRPORTS.map(([code, , , , , latitude, longitude]) => [code, { latitude, longitude }]),
);

/** Great-circle distance between two airports, as the network measures it. */
function kilometres(from: string, to: string): number {
  const [a, b] = [placeOf.get(from)!, placeOf.get(to)!];
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6_371 * Math.asin(Math.sqrt(h));
}

/** Flights grouped by "ORIGIN-DESTINATION". */
function byRoute(flights: readonly WorldFlight[]): Map<string, WorldFlight[]> {
  const routes = new Map<string, WorldFlight[]>();
  for (const flight of flights) {
    const route = `${flight.originCode}-${flight.destinationCode}`;
    const list = routes.get(route);
    if (list) list.push(flight);
    else routes.set(route, [flight]);
  }
  return routes;
}

// Generous timeouts: each build makes about 350,000 flights, and coverage slows that down.
describe(
  'NFR-PORT-01 a world network of real airports for the demo database',
  { timeout: 120_000 },
  () => {
    const flights = buildWorldFlights(NOW);
    const routes = byRoute(flights);

    it('NFR-PORT-01-T11 every airport is valid for the Catalog: a 3-letter code, a real zone, details that fit', () => {
      const codes = new Set<string>();
      for (const [code, name, city, country, timezone] of WORLD_AIRPORTS) {
        expect(code).toMatch(/^[A-Z]{3}$/);
        expect(codes.has(code)).toBe(false);
        codes.add(code);
        expect(isValidTimeZone(timezone)).toBe(true);
        for (const text of [name, city, country]) {
          expect(text.trim().length).toBeGreaterThan(0);
          expect(text.length).toBeLessThanOrEqual(120);
        }
      }
    });

    it('NFR-PORT-01-T12 every airport, and so every country, has at least 10 flights out and 10 in', () => {
      const departures = new Map<string, number>();
      const arrivals = new Map<string, number>();
      for (const flight of flights) {
        departures.set(flight.originCode, (departures.get(flight.originCode) ?? 0) + 1);
        arrivals.set(flight.destinationCode, (arrivals.get(flight.destinationCode) ?? 0) + 1);
      }
      for (const [code] of WORLD_AIRPORTS) {
        expect(departures.get(code) ?? 0, code).toBeGreaterThanOrEqual(10);
        expect(arrivals.get(code) ?? 0, code).toBeGreaterThanOrEqual(10);
      }
      const countries = new Set(flights.map((flight) => countryOf.get(flight.originCode)));
      expect(countries.size).toBe(new Set(countryOf.values()).size);
    });

    it('NFR-PORT-01-T13 every flight follows the Catalog rules the seed relies on', () => {
      const airlines = new Set([...REFERENCE_AIRLINES, ...WORLD_AIRLINES].map(([code]) => code));
      const who = (flight: WorldFlight) => [
        !/^[A-Z0-9]{2}\d{1,4}$/.test(flight.flightNumber) && 'number format',
        !flight.flightNumber.startsWith(flight.airlineCode) && 'number not of its airline',
        !airlines.has(flight.airlineCode) && 'unknown airline',
        !(zoneOf.has(flight.originCode) && zoneOf.has(flight.destinationCode)) && 'unknown airport',
        flight.originCode === flight.destinationCode && 'same origin and destination',
      ];
      const broken = (flight: WorldFlight): string[] =>
        [
          ...who(flight),
          flight.scheduledDepartureUtc <= NOW && 'departs in the past',
          flight.scheduledArrivalUtc <= flight.scheduledDepartureUtc && 'arrives before departing',
          // One currency everywhere, so any outbound and return can share a round-trip booking.
          Object.values(flight.fares).some(
            (fare) =>
              !Number.isInteger(fare.amountMinor) ||
              fare.amountMinor <= 0 ||
              fare.currency !== 'EGP',
          ) && 'fare',
          !(flight.seats.ECONOMY > 0 && flight.seats.BUSINESS > 0) && 'seats',
        ].filter((problem): problem is string => typeof problem === 'string');

      // Checked flight by flight, reported once: 50,000 expect calls would be slow.
      const problems = flights.flatMap((flight) =>
        broken(flight).map((problem) => `${flight.flightNumber}: ${problem}`),
      );
      expect(problems).toEqual([]);
    });

    it('NFR-PORT-01-T14 no flight number is used twice on one local day at its origin', () => {
      // The Catalog rejects that as DUPLICATE_FLIGHT, which the seed would count as already there.
      const seen = new Set<string>();
      const duplicates: string[] = [];
      for (const flight of flights) {
        const key = `${flight.flightNumber}|${localDate(flight.scheduledDepartureUtc, zoneOf.get(flight.originCode)!)}`;
        if (seen.has(key)) duplicates.push(key);
        seen.add(key);
      }
      expect(duplicates).toEqual([]);
      for (const flight of flights.slice(0, 200)) {
        const zone = zoneOf.get(flight.originCode)!;
        expect(localDate(flight.scheduledDepartureUtc, zone)).toBe(
          localDateOf(flight.scheduledDepartureUtc, zone),
        );
      }
    });

    it('NFR-PORT-01-T15 the same moment gives the same schedule, and a later run agrees on the days both cover', () => {
      expect(buildWorldFlights(NOW)).toEqual(flights);

      const tomorrow = new Date(NOW.getTime() + DAY_MS);
      const key = (flight: WorldFlight) =>
        `${flight.flightNumber}|${flight.scheduledDepartureUtc.toISOString()}`;
      const later = new Set(buildWorldFlights(tomorrow).map(key));
      // Days both runs schedule in full, with margin for zones far from UTC and long return legs.
      const today = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate());
      const from = today + 3 * DAY_MS;
      const until = today + WORLD_DAYS * DAY_MS;
      const overlap = flights.filter((flight) => {
        const departure = flight.scheduledDepartureUtc.getTime();
        return departure >= from && departure < until;
      });
      expect(overlap.length).toBeGreaterThan(0);
      expect(overlap.map(key).filter((flightKey) => !later.has(flightKey))).toEqual([]);
    });

    it('NFR-PORT-01-T16 every flight to a smaller airport has a flight back after it lands, for round trips', () => {
      const hubs = new Set(Object.keys(HUBS));
      const stranded = flights
        .filter((flight) => !hubs.has(flight.destinationCode))
        .filter((flight) => {
          const back = routes.get(`${flight.destinationCode}-${flight.originCode}`) ?? [];
          return !back.some((other) => other.scheduledDepartureUtc > flight.scheduledArrivalUtc);
        })
        .map((flight) => `${flight.flightNumber} ${flight.scheduledDepartureUtc.toISOString()}`);
      expect(stranded).toEqual([]);
    });

    it('NFR-PORT-01-T17 hubs connect to each other every day of the window', () => {
      const daily = flights.filter(
        (flight) => flight.originCode === 'CAI' && flight.destinationCode === 'DXB',
      );
      const days = new Set(
        daily.map((flight) => localDateOf(flight.scheduledDepartureUtc, 'Africa/Cairo')),
      );
      expect(days.size).toBeGreaterThanOrEqual(WORLD_DAYS - 1);
    });

    it('NFR-PORT-01-T25 every route has a choice of at least three flights on each full day', () => {
      const perDay = new Map<string, number>();
      for (const flight of flights) {
        const date = localDate(flight.scheduledDepartureUtc, zoneOf.get(flight.originCode)!);
        const key = `${flight.originCode}-${flight.destinationCode}|${date}`;
        perDay.set(key, (perDay.get(key) ?? 0) + 1);
      }
      // Days every route's flights fall on in full, with margin for zones far from UTC.
      const today = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate());
      const days = Array.from({ length: WORLD_DAYS - 4 }, (_, index) =>
        new Date(today + (index + 3) * DAY_MS).toISOString().slice(0, 10),
      );
      const thin = [...routes.keys()].flatMap((route) =>
        days
          .filter(
            (day) =>
              (perDay.get(`${route}|${day}`) ?? 0) < Math.min(TRUNK_FREQUENCY, SPOKE_ROTATIONS),
          )
          .map((day) => `${route} ${day}`),
      );
      expect(thin).toEqual([]);
    });

    it('NFR-PORT-01-T26 hubs within nonstop range all connect, none beyond it, and busy routes have two airlines', () => {
      const hubs = Object.keys(HUBS);
      const unserved = hubs.flatMap((from) =>
        hubs
          .filter((to) => to !== from && kilometres(from, to) <= TRUNK_MAX_KM)
          .filter((to) => !routes.has(`${from}-${to}`))
          .map((to) => `${from}-${to}`),
      );
      expect(unserved).toEqual([]);
      const tooFar = [...routes.keys()].filter(
        (route) => kilometres(...(route.split('-') as [string, string])) > TRUNK_MAX_KM,
      );
      expect(tooFar).toEqual([]);
      // Cairo to New York is just over the first schedule's 9,000 km and flown by both hubs' airlines.
      for (const route of ['CAI-JFK', 'JFK-CAI']) {
        const airlines = new Set((routes.get(route) ?? []).map((flight) => flight.airlineCode));
        expect([...airlines].sort(), route).toEqual(['B6', 'MS']);
      }
    });

    it('NFR-PORT-01-T27 the first schedule keeps its flight numbers and times, so a re-run over it only adds', () => {
      // Recorded from a database seeded with the first schedule (one flight a day per route).
      const recorded = [
        ['MS2073', 'CAI-DXB', '2026-11-24T16:50:00.000Z'],
        ['MS2108', 'CAI-HRG', '2026-11-24T07:55:00.000Z'],
        ['MS2109', 'HRG-CAI', '2026-11-24T10:10:00.000Z'],
        ['LH2228', 'FRA-MUC', '2026-11-25T12:55:00.000Z'],
        ['LH2229', 'MUC-FRA', '2026-11-25T15:00:00.000Z'],
      ];
      const found = recorded.map(([number, route, departure]) =>
        flights.some(
          (flight) =>
            flight.flightNumber === number &&
            `${flight.originCode}-${flight.destinationCode}` === route &&
            flight.scheduledDepartureUtc.toISOString() === departure,
        ),
      );
      expect(found).toEqual(recorded.map(() => true));
    });

    it('NFR-PORT-01-T28 every aircraft turns round for at least 75 minutes, in every season', () => {
      const hubs = new Set(Object.keys(HUBS));
      // Mid-November, Ramadan in Morocco, and April when Egypt and Europe change clocks apart.
      for (const now of [NOW, new Date('2027-03-01T09:00:00Z'), new Date('2027-04-10T09:00:00Z')]) {
        const schedule = now === NOW ? flights : buildWorldFlights(now);
        const byNumber = new Map<string, WorldFlight[]>();
        for (const flight of schedule) {
          byNumber.set(flight.flightNumber, [...(byNumber.get(flight.flightNumber) ?? []), flight]);
        }
        // A rotation flies out as an even number and back as the next one up.
        const rushed = schedule
          .filter((flight) => !hubs.has(flight.destinationCode))
          .filter((flight) => {
            const number = Number(flight.flightNumber.slice(2));
            const backs = byNumber.get(`${flight.airlineCode}${number + 1}`) ?? [];
            const waits = backs
              .map(
                (back) =>
                  back.scheduledDepartureUtc.getTime() - flight.scheduledArrivalUtc.getTime(),
              )
              .filter((wait) => wait > 0);
            return waits.length > 0 && Math.min(...waits) < 75 * 60_000;
          })
          .map((flight) => `${flight.flightNumber} ${flight.scheduledDepartureUtc.toISOString()}`);
        expect(rushed, now.toISOString()).toEqual([]);
      }
    });
  },
);
