import type { Tx } from '../../shared/db';
import type { Result } from '../../shared/result';
import type { Flight } from './flight';
import type { Money } from '../../shared/money';
import type { AirportCode, Cabin, Route } from './value-objects';
import type { FlightListFilter } from './catalog-api';

export interface AirportRecord {
  code: string;
  name: string;
  city: string;
  country: string;
  timezone: string;
}

export interface AirlineRecord {
  code: string;
  name: string;
}

export interface FareRecord {
  flightId: string;
  cabin: Cabin;
  fare: Money;
}

/**
 * Everything the Catalog's use cases need from storage, and nothing about how it is stored
 * (Repository pattern, Catalog pack section 7). PgCatalogRepository is the only file with SQL for
 * this module's tables; InMemoryCatalogRepository stands in for it in unit tests.
 */
export interface CatalogRepository {
  findFlight(id: string, tx?: Tx): Promise<Flight | null>;
  /** Loads a flight and locks its row until the transaction ends. */
  findFlightForUpdate(tx: Tx, id: string): Promise<Flight | null>;
  findFlightsDeparting(route: Route, range: { start: Date; end: Date }): Promise<Flight[]>;
  /** Every flight leaving one airport in the range, whatever its destination. */
  findFlightsDepartingFrom(
    origin: AirportCode,
    range: { start: Date; end: Date },
  ): Promise<Flight[]>;
  /** Every flight to one airport from any of these origins in the range. */
  findFlightsDepartingTo(
    destination: AirportCode,
    origins: readonly string[],
    range: { start: Date; end: Date },
  ): Promise<Flight[]>;
  /** One page of flights by scheduled departure, and how many match in all. Codes are upper case. */
  pageFlights(
    filter: FlightListFilter,
    skip: number,
    take: number,
  ): Promise<{ flights: Flight[]; total: number }>;
  insertFlight(tx: Tx, flight: Flight): Promise<Result<string, 'DUPLICATE_FLIGHT'>>;
  updateFlight(tx: Tx, flight: Flight): Promise<void>;

  findAirports(codes: readonly string[], tx?: Tx): Promise<AirportRecord[]>;
  /** The best matches for a query from foldName(), in the order of matchRank(), busiest first. */
  searchAirports(query: string, limit: number): Promise<AirportRecord[]>;
  /** One page of airports by code; a query matches a code prefix, or text in the city or name. */
  pageAirports(
    query: string | undefined,
    skip: number,
    take: number,
  ): Promise<{ airports: AirportRecord[]; total: number }>;
  lockAirport(tx: Tx, code: string): Promise<AirportRecord | null>;
  deleteAirport(
    tx: Tx,
    code: string,
  ): Promise<Result<void, 'AIRPORT_NOT_FOUND' | 'AIRPORT_IN_USE'>>;
  saveAirport(tx: Tx, airport: AirportRecord): Promise<void>;
  hasDeparturesFrom(tx: Tx, code: string): Promise<boolean>;

  findAirlines(codes: readonly string[], tx?: Tx): Promise<AirlineRecord[]>;

  findFares(flightIds: readonly string[], tx?: Tx): Promise<FareRecord[]>;
  findFare(tx: Tx, flightId: string, cabin: Cabin): Promise<FareRecord | null>;
  saveFare(tx: Tx, fare: FareRecord): Promise<void>;
}

export const CATALOG_REPOSITORY = Symbol('CATALOG_REPOSITORY');
