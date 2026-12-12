import type { Money } from '../../shared/money';
import type { Result } from '../../shared/result';
import type {
  AirportCode,
  AirportInfo,
  Cabin,
  FlightStatus,
  PassengerMix,
  PriceLine,
} from '../flight-catalog/index';

/**
 * The name of a sort order. Supported keys are whatever strategies are registered (see
 * `SortRegistry.keys()`), so adding one never changes this type (Open/Closed).
 */
export type SortKey = string;

/** A local clock time at the origin airport, HH:mm (00:00 to 23:59). */
export type LocalTime = string;

/** US-FS-03: every filter is optional; the ones present combine with AND. */
export interface Filters {
  /** Highest acceptable party total, in integer minor units of the fare currency. */
  maxTotal?: number;
  /** Departure window at the origin airport, both bounds inclusive. */
  departureWindow?: { from: LocalTime; to: LocalTime };
  /** Two-letter airline codes; a flight by any one of them passes (OR). */
  airlines?: string[];
}

/** A one-way question, already shaped by the HTTP schema (pack section 2). */
export interface OneWayCriteria {
  origin: AirportCode;
  destination: AirportCode;
  /** The departure date at the origin airport, YYYY-MM-DD. */
  date: string;
  passengers: PassengerMix;
  cabin: Cabin;
  /** Defaults to PRICE. */
  sort?: SortKey;
  filters?: Filters;
  /** US-FS-08: also offer one-stop itineraries through a hub. Defaults to false. */
  connections?: boolean;
  /** 1-based, defaults to 1. */
  page?: number;
  /** Defaults to 20; anything above 50 is capped to 50. */
  pageSize?: number;
}

/**
 * US-FS-07: the same question over a range of departure dates. Each day is searched as a one-way
 * trip and the best result under the chosen sort is reported, so a traveler can compare days.
 */
export interface FlexibleDateCriteria {
  origin: AirportCode;
  destination: AirportCode;
  /** First departure date at the origin airport, YYYY-MM-DD. */
  dateFrom: string;
  /** Last departure date at the origin airport, inclusive, YYYY-MM-DD. */
  dateTo: string;
  passengers: PassengerMix;
  cabin: Cabin;
  /** Defaults to PRICE. */
  sort?: SortKey;
  filters?: Filters;
  /** US-FS-08: include one-stop itineraries on each day. Defaults to false. */
  connections?: boolean;
}

/**
 * Two legs searched independently (US-FS-06 AC-2). Each leg has its own sort and page; the
 * filters and the page size apply to both legs.
 */
export interface RoundTripCriteria {
  origin: AirportCode;
  destination: AirportCode;
  date: string;
  returnDate: string;
  passengers: PassengerMix;
  cabin: Cabin;
  outboundSort?: SortKey;
  inboundSort?: SortKey;
  outboundPage?: number;
  inboundPage?: number;
  filters?: Filters;
  pageSize?: number;
}

/** One flight of an itinerary. A direct result has one leg; a connection has two (US-FS-08). */
export interface SearchSegment {
  flightId: string;
  flightNumber: string;
  airline: { code: string; name: string };
  origin: AirportInfo;
  destination: AirportInfo;
  departureLocal: string;
  arrivalLocal: string;
  departureUtc: Date;
  arrivalUtc: Date;
  /** Present while DELAYED, shown beside the scheduled departure, never instead of it. */
  estimatedDepartureLocal?: string;
  estimatedDepartureUtc?: Date;
  status: FlightStatus;
  durationMinutes: number;
}

/** One row of the comparison (US-FS-02 AC-1). Money stays in minor units; the UI formats it. */
export interface SearchResult {
  /**
   * Stable identifier for this itinerary: the flight ID for a direct flight, or `first~second`
   * for a connection. Use `legs[].flightId` when a real flight ID is needed.
   */
  flightId: string;
  flightNumber: string;
  airline: { code: string; name: string };
  origin: AirportInfo;
  destination: AirportInfo;
  /** Scheduled times of the whole itinerary: first departure to last arrival. */
  departureLocal: string;
  arrivalLocal: string;
  departureUtc: Date;
  arrivalUtc: Date;
  /** Present while DELAYED, shown beside the scheduled departure, never instead of it. */
  estimatedDepartureLocal?: string;
  estimatedDepartureUtc?: Date;
  status: FlightStatus;
  /** Door-to-door duration, including any layover. */
  durationMinutes: number;
  /** 0 for a direct flight, 1 for a one-stop connection. */
  stops: number;
  cabin: Cabin;
  /**
   * FR 2: seats still available for this itinerary in the requested cabin, after committed and
   * unexpired held seats. A connection reports the tighter of its legs, so it can carry the party.
   */
  availableSeats: number;
  /** One adult's fare in the requested cabin, summed over every leg. */
  adultFare: Money;
  /** The whole party's price, summed over every leg. */
  total: Money;
  /** One line per passenger type; the amounts add up to `total`. */
  breakdown: PriceLine[];
  /** The flights flown, in order. Always at least one. */
  legs: SearchSegment[];
}

/** One page of a filtered, sorted result list (US-FS-05). */
export interface ResultPage {
  items: SearchResult[];
  page: number;
  pageSize: number;
  /** How many results passed the filters, across every page. */
  total: number;
  hasNext: boolean;
  sort: SortKey;
  /** The filters that were applied, echoed back (US-FS-03 AC-4). */
  filters: Filters;
}

export interface RoundTripPage {
  outbound: ResultPage;
  inbound: ResultPage;
}

/** One day of a flexible-date search (US-FS-07): the best flight and how many were found. */
export interface FlexibleDateDay {
  /** The departure date at the origin airport, YYYY-MM-DD. */
  date: string;
  /** The first result under the chosen sort after filters, or null when none were found. */
  best: SearchResult | null;
  /** How many results passed the filters on this day. */
  total: number;
}

export interface FlexibleDatePage {
  /** One entry per day in the requested range, in calendar order. */
  days: FlexibleDateDay[];
  sort: SortKey;
  /** The filters that were applied, echoed back. */
  filters: Filters;
}

/** Expected failures, each reported to the traveler as a 400. */
export type SearchError =
  | 'SAME_AIRPORT'
  | 'UNKNOWN_AIRPORT'
  | 'INVALID_DATE'
  | 'DATE_IN_PAST'
  | 'INVALID_PASSENGERS'
  | 'UNSUPPORTED_SORT'
  | 'INVALID_PAGE'
  | 'INVALID_PAGE_SIZE'
  | 'INVALID_FILTER'
  | 'RETURN_BEFORE_OUTBOUND'
  | 'INVALID_DATE_RANGE'
  | 'DATE_RANGE_TOO_LONG';

/** Search's public boundary. Nothing is held: a result is a snapshot for display. */
export interface SearchApi {
  searchOneWay(criteria: OneWayCriteria): Promise<Result<ResultPage, SearchError>>;
  searchRoundTrip(criteria: RoundTripCriteria): Promise<Result<RoundTripPage, SearchError>>;
  searchFlexibleDates(
    criteria: FlexibleDateCriteria,
  ): Promise<Result<FlexibleDatePage, SearchError>>;
  /** The supported sort keys, for error messages and the UI. */
  sortKeys(): SortKey[];
}

/** Injection token: callers depend on the interface, never on the facade class. */
export const SEARCH_API = Symbol('SEARCH_API');
