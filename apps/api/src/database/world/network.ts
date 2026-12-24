import type { Cabin, NewFlight } from '../../modules/flight-catalog/index';
import { money } from '../../shared/money';
import { WORLD_AIRPORTS, type WorldAirport } from './airports';

/**
 * A synthetic schedule over real airports: a hub-and-spoke network like the real one, where every
 * route has a choice of flights each day.
 *
 * - Hubs fly nonstop to every other hub within TRUNK_MAX_KM, TRUNK_FREQUENCY times a day
 *   (SHUTTLE_FREQUENCY on routes under SHUTTLE_MAX_KM), the two hubs' airlines taking turns.
 * - Every other airport is linked to its SPOKE_HUBS nearest hubs by SPOKE_ROTATIONS rotations a
 *   day: the hub's airline flies out and back, staying the night when it lands too late to return.
 * - Every departure is between 06:00 and 23:00 local time, at the same wall-clock time each day.
 *
 * Pure and deterministic: a flight's existence, time and number depend only on its calendar date,
 * never on the moment the seed runs, so a later run meets the earlier run's flights as duplicates.
 * The first schedule (one flight a day per route) keeps its flight numbers, so a database seeded
 * with it gains the added flights on a re-run instead of mistaking them for the old ones.
 */

/** How many days ahead the world schedule reaches, starting tomorrow. */
export const WORLD_DAYS = 14;

/** The hub airports and the airline based at each. */
export const HUBS: Record<string, string> = {
  CAI: 'MS',
  DXB: 'EK',
  DOH: 'QR',
  IST: 'TK',
  AUH: 'EY',
  RUH: 'SV',
  LHR: 'BA',
  CDG: 'AF',
  FRA: 'LH',
  AMS: 'KL',
  MAD: 'IB',
  FCO: 'AZ',
  ATL: 'DL',
  DFW: 'AA',
  ORD: 'UA',
  JFK: 'B6',
  LAX: 'AS',
  YYZ: 'AC',
  MEX: 'AM',
  BOG: 'AV',
  GRU: 'LA',
  EZE: 'AR',
  ADD: 'ET',
  NBO: 'KQ',
  JNB: 'SA',
  CMN: 'AT',
  LOS: 'P4',
  DEL: 'AI',
  SIN: 'SQ',
  HKG: 'CX',
  PVG: 'MU',
  PEK: 'CA',
  HND: 'JL',
  ICN: 'KE',
  BKK: 'TG',
  KUL: 'MH',
  CGK: 'GA',
  MNL: 'PR',
  SYD: 'QF',
  AKL: 'NZ',
};

/** The longest nonstops flown today are about 15,300 km; hubs farther apart have none. */
export const TRUNK_MAX_KM = 15_500;
/** How far the first schedule's hub routes reached; those keep their flight numbers. */
const FIRST_TRUNK_MAX_KM = 9_000;
/** Hub routes shorter than this are busy shuttles. */
const SHUTTLE_MAX_KM = 3_000;
export const TRUNK_FREQUENCY = 3;
export const SHUTTLE_FREQUENCY = 4;
const SPOKE_HUBS = 3;
/** Closer than this, a hub is a drive away, not a flight. */
const SPOKE_MIN_KM = 150;
/** Out-and-back rotations a day between each smaller airport and each of its hubs. */
export const SPOKE_ROTATIONS = 3;
const TURNAROUND_MINUTES = 75;
/**
 * Returns are timetabled once, on REFERENCE_DATE. Where the two ends change their clocks apart
 * (Egypt and Greece in April, Morocco in Ramadan), the return waits that much longer, so the
 * aircraft still has its turnaround on every day. Two years of days, as Ramadan moves.
 */
const REFERENCE_DATE = '2026-01-15';
const CLOCK_SPAN_DAYS = 2 * 366;
/** Departures leave between these local times: no night flights, and clear of clock changes. */
const FIRST_DEPARTURE_MINUTES = 6 * 60;
const LAST_DEPARTURE_MINUTES = 23 * 60;
/** World flight numbers start here, clear of the hand-written demo numbers below it. */
const FIRST_NUMBER = 2000;
/** Flights added after the first schedule are numbered from here, clear of its numbers. */
const ADDED_NUMBER = 5000;
/** A flight number has at most four digits after the airline code. */
const LAST_NUMBER = 9999;

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;
const CURRENCY = 'EGP';

interface Place {
  code: string;
  timezone: string;
  latitude: number;
  longitude: number;
}

/** One numbered service, flown on the days `flies` allows. */
interface Service {
  number: string;
  airline: string;
  origin: Place;
  destination: Place;
  distanceKm: number;
  /** Local departure time at the origin, HH:MM. */
  departs: string;
  /** Local days after the outbound's date that a return leaves: 1 after a night stop. */
  dayShift: number;
  /** Which of the route's daily flights this is; 0 is the first schedule's. */
  slot: number;
  /** The leg flown back after this one lands, for spoke rotations. */
  back?: Service;
}

/** A flight to create, with the seats to give each cabin. */
export interface WorldFlight extends NewFlight {
  seats: Record<Cabin, number>;
}

/** The world schedule: every service on each of the next `days` days, from tomorrow. */
export function buildWorldFlights(
  now: Date,
  days = WORLD_DAYS,
  airports: readonly WorldAirport[] = WORLD_AIRPORTS,
): WorldFlight[] {
  const services = buildServices(airports.map(toPlace));
  const departureAt = departureClock();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const flights: WorldFlight[] = [];
  for (let offset = 1; offset <= days; offset += 1) {
    const day = todayUtc + offset * DAY_MS;
    for (const service of services) flights.push(...flightsOn(service, day, departureAt));
  }
  return flights.filter((flight) => flight.scheduledDepartureUtc.getTime() > now.getTime());
}

function toPlace([code, , , , timezone, latitude, longitude]: WorldAirport): Place {
  return { code, timezone, latitude, longitude };
}

/**
 * Trunk routes between hubs, then spoke rotations, numbered per airline in a stable order. The
 * first schedule's services are numbered exactly as they always were; the rest after them.
 */
function buildServices(places: readonly Place[]): Service[] {
  const hubs = places.filter((place) => HUBS[place.code]);
  const first: Service[] = [];
  const added: Service[] = [];
  addTrunks(hubs, first, added);
  addRotations(places, hubs, first, added);
  return [...numbered(first, FIRST_NUMBER), ...numbered(added, ADDED_NUMBER)];
}

/** Hub to hub, several times a day; the first schedule's reach goes to `first`. */
function addTrunks(hubs: readonly Place[], first: Service[], added: Service[]): void {
  for (const origin of hubs) {
    for (const destination of hubs) {
      const distanceKm = kilometres(origin, destination);
      if (origin === destination || distanceKm > TRUNK_MAX_KM) continue;
      const frequency = distanceKm < SHUTTLE_MAX_KM ? SHUTTLE_FREQUENCY : TRUNK_FREQUENCY;
      const trunk = service(origin, destination, distanceKm);
      (distanceKm <= FIRST_TRUNK_MAX_KM ? first : added).push(trunk);
      for (let slot = 1; slot < frequency; slot += 1) {
        // The two hubs' airlines take turns, so a busy route has more than one carrier.
        const airline = HUBS[(slot % 2 === 1 ? destination : origin).code];
        added.push({ ...trunk, airline, slot, departs: spread(trunk.departs, slot, frequency) });
      }
    }
  }
}

/** Every smaller airport to its nearest hubs, a rotation from the first schedule and the rest. */
function addRotations(
  places: readonly Place[],
  hubs: readonly Place[],
  first: Service[],
  added: Service[],
): void {
  for (const spoke of places.filter((place) => !HUBS[place.code])) {
    for (const hub of nearestHubs(spoke, hubs)) {
      const departs = timeOfDay(`${hub.code}${spoke.code}`, 6, 15);
      first.push(rotation(hub, spoke, departs, 0));
      for (let slot = 1; slot < SPOKE_ROTATIONS; slot += 1) {
        added.push(rotation(hub, spoke, spread(departs, slot, SPOKE_ROTATIONS), slot));
      }
    }
  }
}

function nearestHubs(spoke: Place, hubs: readonly Place[]): Place[] {
  return hubs
    .map((hub) => ({ hub, distanceKm: kilometres(spoke, hub) }))
    .filter(({ distanceKm }) => distanceKm >= SPOKE_MIN_KM)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.hub.code.localeCompare(b.hub.code))
    .slice(0, SPOKE_HUBS)
    .map(({ hub }) => hub);
}

/** Out from the hub at `departs`, and back from the spoke once it has turned round. */
function rotation(hub: Place, spoke: Place, departs: string, slot: number): Service {
  const distanceKm = kilometres(hub, spoke);
  const out = { ...service(hub, spoke, distanceKm), departs, slot };
  out.back = { ...returnLeg(out), airline: out.airline };
  return out;
}

function service(origin: Place, destination: Place, distanceKm: number): Service {
  return {
    number: '',
    airline: HUBS[origin.code] ?? '',
    origin,
    destination,
    distanceKm,
    departs: timeOfDay(`${origin.code}${destination.code}`, 6, 22),
    dayShift: 0,
    slot: 0,
  };
}

/**
 * The return's fixed local time and day at the spoke, as a timetable would print it: the first
 * five-minute mark after landing, turnaround and any clock-change margin, or 06:00 the next
 * morning when that would be at night. Worked out once, on REFERENCE_DATE, so every day agrees.
 */
function returnLeg(out: Service): Service {
  const back = service(out.destination, out.origin, out.distanceKm);
  const [from, to] = [out.origin.timezone, out.destination.timezone];
  const clockChange = clockMargin(from, to);
  // Minutes from midnight UTC on REFERENCE_DATE: out of the hub, then ready at the spoke.
  const [hours, mins] = out.departs.split(':').map(Number);
  const departure = hours * 60 + mins - offsetOn(REFERENCE_DATE, from);
  const ready = departure + durationMinutes(out.distanceKm) + TURNAROUND_MINUTES + clockChange;
  const local = ready + offsetOn(REFERENCE_DATE, to);
  let dayShift = Math.floor(local / (DAY_MS / MINUTE_MS));
  let minutes = Math.ceil((local - dayShift * (DAY_MS / MINUTE_MS)) / 5) * 5;
  if (minutes < FIRST_DEPARTURE_MINUTES) {
    minutes = FIRST_DEPARTURE_MINUTES;
  } else if (minutes >= LAST_DEPARTURE_MINUTES) {
    dayShift += 1;
    minutes = FIRST_DEPARTURE_MINUTES;
  }
  return { ...back, departs: clock(minutes), dayShift };
}

const clockMargins = new Map<string, number>();

/**
 * The most, in minutes, that the clock at `to` runs further ahead of the clock at `from` on any
 * day of CLOCK_SPAN_DAYS than on REFERENCE_DATE: a return timed on REFERENCE_DATE waits this much
 * extra, so it never leaves before its aircraft has turned round.
 */
function clockMargin(from: string, to: string): number {
  if (from === to) return 0;
  const key = `${from}|${to}`;
  let margin = clockMargins.get(key);
  if (margin === undefined) {
    const [departing, arriving] = [dailyOffsets(from), dailyOffsets(to)];
    const reference = arriving[0] - departing[0];
    margin = 0;
    for (let day = 1; day < CLOCK_SPAN_DAYS; day += 1) {
      margin = Math.max(margin, arriving[day] - departing[day] - reference);
    }
    clockMargins.set(key, margin);
  }
  return margin;
}

const offsetsByZone = new Map<string, Int16Array>();

/** The zone's UTC offset in minutes at noon UTC on each day from REFERENCE_DATE. */
function dailyOffsets(timeZone: string): Int16Array {
  let offsets = offsetsByZone.get(timeZone);
  if (!offsets) {
    offsets = new Int16Array(CLOCK_SPAN_DAYS);
    const first = Date.parse(`${REFERENCE_DATE}T12:00:00Z`);
    for (let day = 0; day < CLOCK_SPAN_DAYS; day += 1) {
      offsets[day] = offsetAt(first + day * DAY_MS, timeZone) / MINUTE_MS;
    }
    offsetsByZone.set(timeZone, offsets);
  }
  return offsets;
}

/** Local time minus UTC, in minutes, at local noon on `date`. */
function offsetOn(date: string, timeZone: string): number {
  const noonUtc = Date.parse(`${date}T12:00:00Z`);
  return offsetAt(noonUtc - offsetAt(noonUtc, timeZone), timeZone) / MINUTE_MS;
}

/**
 * The slot-th of `of` departures a day, spaced evenly through the 06:00 to 23:00 window from the
 * route's first departure and wrapping round within it.
 */
function spread(departs: string, slot: number, of: number): string {
  const window = LAST_DEPARTURE_MINUTES - FIRST_DEPARTURE_MINUTES;
  const [hours, minutes] = departs.split(':').map(Number);
  const start = hours * 60 + minutes - FIRST_DEPARTURE_MINUTES;
  const step = Math.round((slot * window) / of / 5) * 5;
  return clock(FIRST_DEPARTURE_MINUTES + ((start + step) % window));
}

/**
 * Each airline numbers its services from `from` in a stable order; a rotation takes an even-odd
 * pair. Services that share a route are told apart by slot.
 */
function numbered(services: Service[], from: number): Service[] {
  const next = new Map<string, number>();
  const order = (item: Service) => `${routeKey(item)}|${item.slot}`;
  const sorted = [...services].sort((a, b) => order(a).localeCompare(order(b)));
  for (const item of sorted) {
    const airline = item.airline;
    let number = next.get(airline) ?? from;
    if (item.back && number % 2 === 1) number += 1;
    const last = number + (item.back ? 1 : 0);
    if (last > LAST_NUMBER) throw new Error(`Airline ${airline} has run out of flight numbers`);
    item.number = `${airline}${number}`;
    if (item.back) item.back.number = `${airline}${number + 1}`;
    next.set(airline, last + 1);
  }
  return sorted;
}

/** The flights a service makes on one calendar day: one, or a rotation's two. */
function flightsOn(item: Service, dayUtc: number, departureAt: DepartureClock): WorldFlight[] {
  const departure = departureAt(dayUtc, item.departs, item.origin.timezone);
  if (!departure) return [];
  const out = flight(item, departure);
  if (!item.back) return [out];
  const back = item.back;
  const returns = departureAt(dayUtc + back.dayShift * DAY_MS, back.departs, back.origin.timezone);
  return returns ? [out, flight(back, returns)] : [out];
}

type DepartureClock = (dayUtc: number, time: string, timeZone: string) => Date | null;

/**
 * Local wall-clock departures, resolving each zone's UTC offset once per day: Intl is slow, and
 * 350,000 flights would otherwise take minutes. The offset is read at noon; every departure,
 * returns included, is between 06:00 and 23:00, after the night-time clock changes zones make.
 */
function departureClock(): DepartureClock {
  const offsets = new Map<string, number>();
  return (dayUtc, time, timeZone) => {
    const key = `${timeZone}|${dayUtc}`;
    let offset = offsets.get(key);
    if (offset === undefined) {
      // At noon UTC first, then at that zone's local noon, as the clocks never change at noon.
      const noonUtc = dayUtc + 12 * 60 * MINUTE_MS;
      offset = offsetAt(noonUtc - offsetAt(noonUtc, timeZone), timeZone);
      offsets.set(key, offset);
    }
    const [hours, minutes] = time.split(':').map(Number);
    return new Date(dayUtc + (hours * 60 + minutes) * MINUTE_MS - offset);
  };
}

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

/** The zone's offset from UTC at an instant, in milliseconds, with one formatter per zone. */
function offsetAt(instant: number, timeZone: string): number {
  let format = zoneFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    });
    zoneFormats.set(timeZone, format);
  }
  const part: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const { type, value } of format.formatToParts(instant)) part[type] = Number(value);
  const local = Date.UTC(
    part.year ?? 0,
    (part.month ?? 1) - 1,
    part.day ?? 1,
    part.hour ?? 0,
    part.minute ?? 0,
  );
  return local - Math.floor(instant / MINUTE_MS) * MINUTE_MS;
}

function flight(item: Service, departure: Date): WorldFlight {
  const economy = economyFare(item);
  return {
    flightNumber: item.number,
    airlineCode: item.airline,
    originCode: item.origin.code,
    destinationCode: item.destination.code,
    scheduledDepartureUtc: departure,
    scheduledArrivalUtc: new Date(
      departure.getTime() + durationMinutes(item.distanceKm) * MINUTE_MS,
    ),
    fares: {
      ECONOMY: money(economy * 100, CURRENCY),
      BUSINESS: money(roundTo(economy * 4, 50) * 100, CURRENCY),
    },
    seats:
      item.distanceKm < 3_000 ? { ECONOMY: 150, BUSINESS: 12 } : { ECONOMY: 260, BUSINESS: 30 },
  };
}

/** Cruise at about 800 km/h, plus half an hour of taxi, climb and approach. */
function durationMinutes(distanceKm: number): number {
  return roundTo(30 + (distanceKm / 800) * 60, 5);
}

/**
 * In whole pounds: a base plus a rate per kilometre, give or take 10% per route, and per flight
 * on the route, so the day's choices differ in price. The first schedule's fares are unchanged.
 */
function economyFare(item: Service): number {
  const key = item.slot === 0 ? routeKey(item) : `${routeKey(item)}${item.slot}${item.airline}`;
  const spread = 0.9 + (hash(key) % 21) / 100;
  return roundTo((2_000 + 3.6 * item.distanceKm) * spread, 50);
}

/** A departure time between `fromHour` and `toHour` local, on a five-minute grid. */
function timeOfDay(key: string, fromHour: number, toHour: number): string {
  return clock(fromHour * 60 + (hash(key) % ((toHour - fromHour) * 12)) * 5);
}

/** Minutes after midnight as HH:MM. */
function clock(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function routeKey(item: Service): string {
  return `${item.origin.code}${item.destination.code}`;
}

/** Great-circle distance. */
function kilometres(a: Place, b: Place): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const [lat1, lat2] = [radians(a.latitude), radians(b.latitude)];
  const deltaLat = lat2 - lat1;
  const deltaLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return 2 * 6_371 * Math.asin(Math.sqrt(h));
}

/** FNV-1a: a stable spread for times, days and fares, the same on every run. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (const character of text) {
    value ^= character.charCodeAt(0);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

function roundTo(value: number, step: number): number {
  return Math.max(step, Math.round(value / step) * step);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
