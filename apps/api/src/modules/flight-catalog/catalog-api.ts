import type { Result } from '../../shared/result';
import type { Tx } from '../../shared/db';
import type { NewFlight, FlightRuleError, StatusRuleError } from './flight';
import type { FlightStatus } from './flight-status';
import type { Money } from '../../shared/money';
import type { PassengerMix, PriceQuote, PricingError } from './pricing';
import type { AirportCode, Cabin, Route } from './value-objects';

/** What other modules learn about a flight. Times are UTC instants plus airport-local strings. */
export interface FlightInfo {
  id: string;
  flightNumber: string;
  airline: { code: string; name: string };
  origin: AirportInfo;
  destination: AirportInfo;
  scheduledDepartureUtc: Date;
  scheduledArrivalUtc: Date;
  scheduledDepartureLocal: string;
  scheduledArrivalLocal: string;
  durationMinutes: number;
  /** Present while DELAYED: the new time, shown beside the original scheduled time. */
  estimatedDepartureUtc?: Date;
  estimatedDepartureLocal?: string;
  status: FlightStatus;
  cancelReason?: string;
  /** Adult fare per cabin, in integer minor units. */
  fares: Partial<Record<Cabin, Money>>;
}

export interface AirportInfo {
  code: string;
  name: string;
  city: string;
  timezone: string;
}

export interface AirportSuggestion {
  code: string;
  name: string;
  city: string;
  country: string;
}

export interface AirportInput {
  code: string;
  name: string;
  city: string;
  country: string;
  timezone: string;
}

/** Which flights an administrator wants listed; every field narrows the list. */
export interface FlightListFilter {
  origin?: string;
  destination?: string;
  flightNumber?: string;
  status?: FlightStatus;
  /** Scheduled departure at or after this instant. */
  departingFrom?: Date;
  /** Scheduled departure before this instant. */
  departingBefore?: Date;
}

export interface PageRequest {
  /** Counted from 1. */
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export type CreateFlightError = FlightRuleError | 'DUPLICATE_FLIGHT';
export type ChangeStatusError = StatusRuleError | 'FLIGHT_NOT_FOUND';
export type FareError = 'FLIGHT_NOT_FOUND' | 'INVALID_CABIN' | 'INVALID_FARE' | 'CURRENCY_MISMATCH';
export type AirportError =
  | 'INVALID_AIRPORT_CODE'
  | 'INVALID_TIMEZONE'
  | 'INVALID_AIRPORT_DETAILS'
  /** Flights store their departure date in the origin's zone, so it cannot move under them. */
  | 'TIMEZONE_IN_USE';

/**
 * The Catalog's public boundary (Catalog pack, section 2). Reads are for any module; the write
 * methods are for Administration commands and run inside the command's transaction.
 */
export interface CatalogApi {
  getFlightForUpdate(tx: Tx, id: string): Promise<FlightInfo | null>;
  getFlight(id: string, tx?: Tx): Promise<FlightInfo | null>;
  findFlights(route: Route, localDate: string): Promise<FlightInfo[]>;
  /** Every flight leaving this airport during one local day there; used to find connections. */
  findFlightsFrom(origin: AirportCode, localDate: string): Promise<FlightInfo[]>;
  /** Flights from any of these airports to one destination, leaving in [start, end): second legs. */
  findFlightsInto(
    destination: AirportCode,
    origins: readonly string[],
    departing: { start: Date; end: Date },
  ): Promise<FlightInfo[]>;
  searchAirports(query: string): Promise<AirportSuggestion[]>;
  /** Every flight, by scheduled departure, a page at a time (administration). */
  listFlights(filter: FlightListFilter, page: PageRequest): Promise<Page<FlightInfo>>;
  /** Every airport, by code, a page at a time; a query narrows by code, city or name. */
  listAirports(query: string | undefined, page: PageRequest): Promise<Page<AirportInput>>;
  /** The known airports among these codes, with their time zones, in one query. Unknown codes are left out. */
  getAirports(codes: readonly string[]): Promise<AirportInfo[]>;
  isBookable(flight: FlightInfo, now: Date): boolean;
  priceParty(
    flight: FlightInfo,
    cabin: Cabin,
    party: PassengerMix,
  ): Result<PriceQuote, PricingError>;

  createFlight(tx: Tx, input: NewFlight): Promise<Result<string, CreateFlightError>>;
  changeStatus(
    tx: Tx,
    id: string,
    next: FlightStatus,
    estimatedDepartureUtc?: Date,
    cancelReason?: string,
  ): Promise<Result<FlightStatus, ChangeStatusError>>;
  setFare(tx: Tx, id: string, cabin: Cabin, fare: Money): Promise<Result<Money | null, FareError>>;
  airport(code: string, tx?: Tx): Promise<AirportInput | null>;
  lockAirport(tx: Tx, code: string): Promise<AirportInput | null>;
  deleteAirport(
    tx: Tx,
    code: string,
  ): Promise<Result<void, 'AIRPORT_NOT_FOUND' | 'AIRPORT_IN_USE'>>;
  upsertAirport(tx: Tx, input: AirportInput): Promise<Result<string, AirportError>>;
}

/** Injection token: other modules depend on the interface, never on the class behind it. */
export const CATALOG_API = Symbol('CATALOG_API');
