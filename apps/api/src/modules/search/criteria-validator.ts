import { err, ok, type Result } from '../../shared/result';
import { isLocalDate, localDateOf } from '../../shared/time';
import { type AirportInfo, type PassengerMix, Route } from '../flight-catalog/index';
import { isValidFilters } from './filtering/filters';
import { type PageRequest, pageRequest } from './paginate';
import type { Filters, FlexibleDateCriteria, OneWayCriteria, SearchError } from './search-api';
import type { SortRegistry } from './sorting/sort-registry';
import type { SortStrategy } from './sorting/sort-strategy';

export const DEFAULT_SORT = 'PRICE';
/** Adults and children together: 1 to 9 (overview 4.3). Infants sit on a lap. */
export const MAX_SEATED_PASSENGERS = 9;
/** US-FS-07: a flexible search is at most a week, so it stays one cheap request. */
export const MAX_FLEXIBLE_DAYS = 7;

/** What step 1 hands the rest of the pipeline once the criteria are known to be valid. */
export interface CheckedCriteria extends PageRequest {
  route: Route;
  sort: SortStrategy;
  filters: Filters;
}

/** The shared part of a flexible-date query: everything except the dates themselves. */
export interface CheckedFlexibleCriteria {
  route: Route;
  sort: SortStrategy;
  filters: Filters;
}

/**
 * Step 1, the part that needs no data: shape and ranges of every criterion. Runs before any
 * query, so a bad request costs nothing.
 */
export function checkCriteria(
  criteria: OneWayCriteria,
  sorts: SortRegistry,
): Result<CheckedCriteria, SearchError> {
  const common = checkCommon(criteria, sorts);
  if (!common.ok) return common;
  if (!isLocalDate(criteria.date)) return err('INVALID_DATE');
  const paging = pageRequest(criteria.page, criteria.pageSize);
  if (!paging.ok) return paging;
  return ok({ ...common.value, ...paging.value });
}

/** US-FS-07: the shared rules plus a real, ordered, at-most-a-week range of dates. */
export function checkFlexibleCriteria(
  criteria: FlexibleDateCriteria,
  sorts: SortRegistry,
): Result<CheckedFlexibleCriteria, SearchError> {
  const common = checkCommon(criteria, sorts);
  if (!common.ok) return common;
  if (!isLocalDate(criteria.dateFrom) || !isLocalDate(criteria.dateTo)) {
    return err('INVALID_DATE');
  }
  // YYYY-MM-DD strings compare in calendar order.
  if (criteria.dateTo < criteria.dateFrom) return err('INVALID_DATE_RANGE');
  if (inclusiveDays(criteria.dateFrom, criteria.dateTo) > MAX_FLEXIBLE_DAYS) {
    return err('DATE_RANGE_TOO_LONG');
  }
  return common;
}

/** Everything a one-way and a flexible-date query share. */
function checkCommon(
  criteria: OneWayCriteria | FlexibleDateCriteria,
  sorts: SortRegistry,
): Result<CheckedFlexibleCriteria, SearchError> {
  const route = Route.between(criteria.origin, criteria.destination);
  if (!route.ok) return route;
  if (!isValidParty(criteria.passengers)) return err('INVALID_PASSENGERS');
  if (!isValidFilters(criteria.filters ?? {})) return err('INVALID_FILTER');
  const sort = sorts.get(criteria.sort ?? DEFAULT_SORT);
  if (!sort) return err('UNSUPPORTED_SORT');
  return ok({ route: route.value, sort, filters: criteria.filters ?? {} });
}

/** How many calendar days the inclusive range covers (10 to 10 is one day). */
export function inclusiveDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

/** Every YYYY-MM-DD in the inclusive range, in calendar order. */
export function datesBetween(from: string, to: string): string[] {
  return Array.from({ length: inclusiveDays(from, to) }, (_, offset) =>
    addDays(from, offset),
  );
}

/** Calendar-date arithmetic in UTC, so a DST change never skips or repeats a day. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const isCount = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** Whole numbers, 1 to 9 seated passengers, and no more infants than adults. */
export function isValidParty({ adults, children = 0, infants = 0 }: PassengerMix): boolean {
  if (![adults, children, infants].every(isCount)) return false;
  const seated = adults + children;
  return seated >= 1 && seated <= MAX_SEATED_PASSENGERS && infants <= adults;
}

/**
 * Step 1, the part that needs the airports: both must exist, and the date must not be before
 * today on the origin airport's clock (US-FS-01 AC-5, NFR-DATA-02). Today itself is accepted.
 */
export function checkAirportsAndDate(
  criteria: OneWayCriteria,
  airports: readonly AirportInfo[],
  now: Date,
): SearchError | null {
  const origin = airports.find((airport) => airport.code === criteria.origin.value);
  const destination = airports.find((airport) => airport.code === criteria.destination.value);
  if (!origin || !destination) return 'UNKNOWN_AIRPORT';
  // YYYY-MM-DD strings compare in calendar order.
  if (criteria.date < localDateOf(now, origin.timezone)) return 'DATE_IN_PAST';
  return null;
}

/** The same airport and past-date check for a flexible range: the first day is the one judged. */
export function checkAirportsAndDateRange(
  criteria: FlexibleDateCriteria,
  airports: readonly AirportInfo[],
  now: Date,
): SearchError | null {
  const origin = airports.find((airport) => airport.code === criteria.origin.value);
  const destination = airports.find((airport) => airport.code === criteria.destination.value);
  if (!origin || !destination) return 'UNKNOWN_AIRPORT';
  if (criteria.dateFrom < localDateOf(now, origin.timezone)) return 'DATE_IN_PAST';
  return null;
}
