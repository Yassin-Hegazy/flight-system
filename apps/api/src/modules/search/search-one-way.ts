import { Inject, Injectable } from '@nestjs/common';
import { err, ok, type Result } from '../../shared/result';
import { CLOCK, type Clock } from '../../shared/time';
import {
  AirportCode,
  CATALOG_API,
  type CatalogApi,
  type FlightInfo,
  Route,
} from '../flight-catalog/index';
import { INVENTORY_API, type InventoryApi } from '../inventory/index';
import {
  addDays,
  type CheckedCriteria,
  checkAirportsAndDate,
  checkCriteria,
} from './criteria-validator';
import { buildFilter } from './filtering/filters';
import { paginate } from './paginate';
import { toConnectionResult, toSearchResult } from './result-mapper';
import type { OneWayCriteria, ResultPage, SearchError, SearchResult } from './search-api';
import { SortRegistry } from './sorting/sort-registry';

/** US-FS-08: a connection needs time to change planes, and cannot be a whole day's wait. */
const MIN_CONNECTION_MINUTES = 45;
const MAX_CONNECTION_MINUTES = 24 * 60;
/** Bounds on the extra work a connection search can do. */
const MAX_CONNECTION_HUBS = 10;
const MAX_SECOND_LEGS_PER_FIRST = 3;

/** Two flights that together fly the requested route through one hub. */
interface Connection {
  first: FlightInfo;
  second: FlightInfo;
}

/**
 * The one-way search use case: the imperative part of the module. Every search runs the same
 * steps in this order (pack section 3.1), each step a small function of its own:
 *
 *   1. validate             checkCriteria, then one airport read for checkAirportsAndDate
 *   2. candidates           catalog.findFlights: one route, one local day
 *   3. bookable             catalog.isBookable: pure, no I/O
 *   4. seats                ONE batched inventory.checkAvailability for every bookable flight
 *   5. price                catalog.priceParty: pure; a flight that cannot be priced is dropped
 *   6-8. filter, sort, page present()
 *
 * US-FS-08 adds a second kind of candidate: a one-stop itinerary through a hub. Its two flights
 * join the same availability batch, so a search still makes one Inventory read. Connection search
 * is opt-in (`criteria.connections`), so direct-only searches keep their old cost.
 *
 * Cheap, narrowing steps come first, so the expensive ones run on fewer flights.
 */
@Injectable()
export class SearchOneWay {
  constructor(
    @Inject(CATALOG_API) private readonly catalog: CatalogApi,
    @Inject(INVENTORY_API) private readonly inventory: InventoryApi,
    private readonly sorts: SortRegistry,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(criteria: OneWayCriteria): Promise<Result<ResultPage, SearchError>> {
    const checked = checkCriteria(criteria, this.sorts);
    if (!checked.ok) return checked;
    const now = this.clock.now();
    const airports = await this.catalog.getAirports([
      criteria.origin.value,
      criteria.destination.value,
    ]);
    const invalid = checkAirportsAndDate(criteria, airports, now);
    if (invalid) return err(invalid);

    const direct = await this.directCandidates(checked.value.route, criteria.date, now);
    const connections = criteria.connections
      ? await this.connectionCandidates(checked.value.route, criteria.date, now)
      : [];

    // One Inventory call for every flight in every candidate, direct and connecting alike.
    const seats = await this.seatsFor(
      [...direct, ...connections.flatMap(({ first, second }) => [first, second])],
      criteria,
    );
    const results = [
      ...this.price(
        direct.filter((flight) => seats.has(flight.id)),
        criteria,
        seats,
      ),
      ...this.priceConnections(
        connections.filter(({ first, second }) => seats.has(first.id) && seats.has(second.id)),
        criteria,
        seats,
      ),
    ];
    return ok(present(results, checked.value));
  }

  /** Step 2 and 3 for direct flights: the route's flights on the day that are still on sale. */
  private async directCandidates(
    route: Route,
    date: string,
    now: Date,
  ): Promise<FlightInfo[]> {
    const candidates = await this.catalog.findFlights(route, date);
    return candidates.filter((flight) => this.catalog.isBookable(flight, now));
  }

  /**
   * US-FS-08: first legs out of the origin, then the flights that leave each hub for the
   * destination. The next local day is included, so an overnight arrival can still connect.
   */
  private async connectionCandidates(
    route: Route,
    date: string,
    now: Date,
  ): Promise<Connection[]> {
    const firstLegs = (await this.catalog.findFlightsFrom(route.origin, date))
      .filter((flight) => flight.destination.code !== route.destination.value)
      .filter((flight) => this.catalog.isBookable(flight, now));

    const hubs = [...new Set(firstLegs.map((flight) => flight.destination.code))]
      .filter((code) => code !== route.destination.value)
      .slice(0, MAX_CONNECTION_HUBS);
    const nextDate = addDays(date, 1);
    const secondsByHub = new Map<string, FlightInfo[]>();

    await Promise.all(
      hubs.map(async (hub) => {
        const hubToDestination = Route.between(AirportCode.of(hub), route.destination);
        if (!hubToDestination.ok) return;
        const [sameDay, nextDay] = await Promise.all([
          this.catalog.findFlights(hubToDestination.value, date),
          this.catalog.findFlights(hubToDestination.value, nextDate),
        ]);
        secondsByHub.set(hub, [...sameDay, ...nextDay]);
      }),
    );

    const connections: Connection[] = [];
    for (const first of firstLegs) {
      const seconds = (secondsByHub.get(first.destination.code) ?? [])
        .filter((second) => this.catalog.isBookable(second, now))
        .filter((second) => connects(first, second))
        .sort(
          (a, b) => a.scheduledDepartureUtc.getTime() - b.scheduledDepartureUtc.getTime(),
        )
        .slice(0, MAX_SECOND_LEGS_PER_FIRST);
      for (const second of seconds) connections.push({ first, second });
    }
    return connections;
  }

  /**
   * Step 4: one Inventory call for every distinct flight. Infants take no seat; Inventory knows
   * that. A flight stays only when its inventory exists and can accommodate the party.
   */
  private async seatsFor(
    flights: FlightInfo[],
    criteria: OneWayCriteria,
  ): Promise<Map<string, number>> {
    const unique = [...new Map(flights.map((flight) => [flight.id, flight])).values()];
    const availability = await this.inventory.checkAvailability(
      unique.map((flight) => ({
        flightId: flight.id,
        cabin: criteria.cabin,
        passengers: criteria.passengers,
      })),
    );
    // The criteria were validated in step 1, so a refusal here is a fault, not "no seats".
    if (!availability.ok) {
      throw new Error(`Inventory refused a validated search: ${availability.error}`);
    }
    // One answer per request, in input order. Keep the seat count for the results (FR 2).
    return new Map(
      unique.flatMap((flight, index) => {
        const answer = availability.value[index];
        return answer.inventoryFound && answer.canAccommodate
          ? [[flight.id, answer.availableSeats] as const]
          : [];
      }),
    );
  }

  /** Step 5: the Catalog's party price, the same one Booking charges. */
  private price(
    flights: FlightInfo[],
    criteria: OneWayCriteria,
    seats: Map<string, number>,
  ): SearchResult[] {
    return flights.flatMap((flight) => {
      const quote = this.catalog.priceParty(flight, criteria.cabin, criteria.passengers);
      const availableSeats = seats.get(flight.id);
      return quote.ok && availableSeats !== undefined
        ? [toSearchResult(flight, quote.value, availableSeats)]
        : [];
    });
  }

  /** Step 5 for connections: both legs are priced, and an unpriceable leg drops the itinerary. */
  private priceConnections(
    connections: Connection[],
    criteria: OneWayCriteria,
    seats: Map<string, number>,
  ): SearchResult[] {
    return connections.flatMap(({ first, second }) => {
      const firstQuote = this.catalog.priceParty(first, criteria.cabin, criteria.passengers);
      const secondQuote = this.catalog.priceParty(second, criteria.cabin, criteria.passengers);
      const firstSeats = seats.get(first.id);
      const secondSeats = seats.get(second.id);
      if (
        !firstQuote.ok ||
        !secondQuote.ok ||
        firstSeats === undefined ||
        secondSeats === undefined
      ) {
        return [];
      }
      // The party must fit on every leg, so a connection is only as available as its tighter leg.
      const result = toConnectionResult(
        first,
        firstQuote.value,
        second,
        secondQuote.value,
        Math.min(firstSeats, secondSeats),
      );
      return result ? [result] : [];
    });
  }
}

/** A valid connection: leaves the first leg's destination after a sensible layover. */
function connects(first: FlightInfo, second: FlightInfo): boolean {
  if (second.origin.code !== first.destination.code) return false;
  const arrival = first.scheduledArrivalUtc.getTime();
  const departure = second.scheduledDepartureUtc.getTime();
  return (
    departure >= arrival + MIN_CONNECTION_MINUTES * 60_000 &&
    departure <= arrival + MAX_CONNECTION_MINUTES * 60_000
  );
}

/** Steps 6 to 8. Sorting and filtering happen before paging, so `total` counts every page. */
function present(results: SearchResult[], checked: CheckedCriteria): ResultPage {
  const kept = results.filter(buildFilter(checked.filters));
  const sorted = kept.sort((a, b) => checked.sort.compare(a, b));
  return { ...paginate(sorted, checked), sort: checked.sort.key, filters: checked.filters };
}
