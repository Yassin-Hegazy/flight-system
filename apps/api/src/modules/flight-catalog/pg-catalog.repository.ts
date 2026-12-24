import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, type EntityManager, In, QueryFailedError } from 'typeorm';
import { isUniqueViolation, type Tx } from '../../shared/db';
import { money } from '../../shared/money';
import { err, ok, type Result } from '../../shared/result';
import { AirlineEntity } from './airline.entity';
import { AirportEntity } from './airport.entity';
import { LAST_CITY_RANK } from './airport-match';
import type {
  AirlineRecord,
  AirportRecord,
  CatalogRepository,
  FareRecord,
} from './catalog.repository';
import type { FlightListFilter } from './catalog-api';
import { Flight } from './flight';
import { FlightFareEntity } from './flight-fare.entity';
import { parseFlightStatus } from './flight-status';
import { FlightEntity } from './flight.entity';
import { AirportCode, type Cabin, FlightNumber, Route } from './value-objects';

/** The SQL twin of foldName(): a name as people type it, whatever its accents and punctuation. */
const folded = (column: string) => {
  const plain = `regexp_replace(normalize(${column}, NFD), '[\\u0300-\\u036f''’‘ʻ"]', '', 'g')`;
  const lower = `replace(LOWER(translate(${plain}, 'ØøŁłĐđı', 'oollddi')), 'æ', 'ae')`;
  return `btrim(regexp_replace(${lower}, '[[:space:]().,/–-]+', ' ', 'g'))`;
};

/** PostgreSQL implementation of CatalogRepository: the only file with SQL for Catalog tables. */
@Injectable()
export class PgCatalogRepository implements CatalogRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private get db(): EntityManager {
    return this.dataSource.manager;
  }

  async findFlight(id: string, tx = this.db): Promise<Flight | null> {
    const row = await tx.findOne(FlightEntity, { where: { id } });
    return row ? toFlight(row) : null;
  }

  async findFlightForUpdate(tx: Tx, id: string): Promise<Flight | null> {
    const row = await tx.findOne(FlightEntity, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    return row ? toFlight(row) : null;
  }

  async findFlightsDeparting(route: Route, range: { start: Date; end: Date }): Promise<Flight[]> {
    const rows = await this.db
      .createQueryBuilder(FlightEntity, 'flight')
      .where('flight.originCode = :origin', { origin: route.origin.value })
      .andWhere('flight.destinationCode = :destination', { destination: route.destination.value })
      .andWhere('flight.scheduledDepartureUtc >= :start', { start: range.start })
      .andWhere('flight.scheduledDepartureUtc < :end', { end: range.end })
      .orderBy('flight.scheduledDepartureUtc', 'ASC')
      .getMany();
    return rows.map(toFlight);
  }

  async findFlightsDepartingFrom(
    origin: AirportCode,
    range: { start: Date; end: Date },
  ): Promise<Flight[]> {
    const rows = await this.db
      .createQueryBuilder(FlightEntity, 'flight')
      .where('flight.originCode = :origin', { origin: origin.value })
      .andWhere('flight.scheduledDepartureUtc >= :start', { start: range.start })
      .andWhere('flight.scheduledDepartureUtc < :end', { end: range.end })
      .orderBy('flight.scheduledDepartureUtc', 'ASC')
      .getMany();
    return rows.map(toFlight);
  }

  async findFlightsDepartingTo(
    destination: AirportCode,
    origins: readonly string[],
    range: { start: Date; end: Date },
  ): Promise<Flight[]> {
    const rows = await this.db
      .createQueryBuilder(FlightEntity, 'flight')
      .where('flight.originCode IN (:...origins)', { origins })
      .andWhere('flight.destinationCode = :destination', { destination: destination.value })
      .andWhere('flight.scheduledDepartureUtc >= :start', { start: range.start })
      .andWhere('flight.scheduledDepartureUtc < :end', { end: range.end })
      .orderBy('flight.scheduledDepartureUtc', 'ASC')
      .getMany();
    return rows.map(toFlight);
  }

  async pageFlights(
    filter: FlightListFilter,
    skip: number,
    take: number,
  ): Promise<{ flights: Flight[]; total: number }> {
    const query = this.db.createQueryBuilder(FlightEntity, 'flight');
    if (filter.origin) query.andWhere('flight.originCode = :origin', { origin: filter.origin });
    if (filter.destination)
      query.andWhere('flight.destinationCode = :destination', { destination: filter.destination });
    if (filter.flightNumber)
      query.andWhere('flight.flightNumber = :number', { number: filter.flightNumber });
    if (filter.status) query.andWhere('flight.status = :status', { status: filter.status });
    if (filter.departingFrom)
      query.andWhere('flight.scheduledDepartureUtc >= :from', { from: filter.departingFrom });
    if (filter.departingBefore)
      query.andWhere('flight.scheduledDepartureUtc < :before', { before: filter.departingBefore });
    const [rows, total] = await query
      .orderBy('flight.scheduledDepartureUtc', 'ASC')
      .addOrderBy('flight.id', 'ASC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { flights: rows.map(toFlight), total };
  }

  /**
   * Inserts a new flight. A duplicate is reported as a result; PostgreSQL has then aborted the
   * transaction, so the caller must roll back.
   */
  async insertFlight(tx: Tx, flight: Flight): Promise<Result<string, 'DUPLICATE_FLIGHT'>> {
    try {
      const saved = await tx.save(FlightEntity, toRow(flight));
      return ok(saved.id);
    } catch (error) {
      if (isUniqueViolation(error)) return err('DUPLICATE_FLIGHT');
      throw error;
    }
  }

  async updateFlight(tx: Tx, flight: Flight): Promise<void> {
    if (!flight.id) throw new Error('Cannot update a flight that has not been saved');
    await tx.update(FlightEntity, { id: flight.id }, toRow(flight));
  }

  async findAirports(codes: readonly string[], tx = this.db): Promise<AirportRecord[]> {
    if (codes.length === 0) return [];
    return tx.find(AirportEntity, { where: { code: In([...codes]) } });
  }

  async searchAirports(query: string, limit: number): Promise<AirportRecord[]> {
    // % and _ typed by the user are text, not LIKE wildcards.
    const literal = query.replace(/[\\%_]/g, (character) => `\\${character}`);
    // The ranks are those of matchRank(). Only airports matched by their city have their departures
    // counted, which one index answers: a word like "international" is in most airport names.
    return this.db.query<AirportRecord[]>(
      `WITH known AS MATERIALIZED (
         SELECT code, name, city, country, timezone, LOWER(code) AS "foldedCode",
                ${folded(`split_part(split_part(city, '(', 1), ',', 1)`)} AS "foldedMain",
                ${folded('city')} AS "foldedCity", ${folded('name')} AS "foldedName"
         FROM airports
       ), ranked AS MATERIALIZED (
         SELECT *, CASE
           WHEN "foldedCode" = $1 THEN 0
           WHEN "foldedMain" = $1 THEN 1
           WHEN "foldedMain" LIKE $2 || '%' THEN 2
           WHEN ' ' || "foldedCity" LIKE '% ' || $2 || '%' THEN ${LAST_CITY_RANK}
           WHEN "foldedCode" LIKE $2 || '%' OR ' ' || "foldedName" LIKE '% ' || $2 || '%' THEN 4
           WHEN "foldedCity" LIKE '%' || $2 || '%' OR "foldedName" LIKE '%' || $2 || '%' THEN 5
         END AS rank
         FROM known
       )
       SELECT code, name, city, country, timezone FROM ranked
       WHERE rank IS NOT NULL
       ORDER BY rank, CASE WHEN rank <= ${LAST_CITY_RANK} THEN
         (SELECT count(*) FROM flights WHERE flights."originCode" = ranked.code) ELSE 0 END DESC, code
       LIMIT $3`,
      [query, literal, limit],
    );
  }

  async pageAirports(
    search: string | undefined,
    skip: number,
    take: number,
  ): Promise<{ airports: AirportRecord[]; total: number }> {
    const query = this.db.createQueryBuilder(AirportEntity, 'airport');
    if (search) {
      // As in searchAirports: % and _ typed by the user are text, not LIKE wildcards.
      const literal = search.toLowerCase().replace(/[\\%_]/g, (character) => `\\${character}`);
      query.where(
        new Brackets((match) =>
          match
            .where(`LOWER(airport.code) LIKE :prefix ESCAPE '\\'`, { prefix: `${literal}%` })
            .orWhere(`LOWER(airport.city) LIKE :contains ESCAPE '\\'`, {
              contains: `%${literal}%`,
            })
            .orWhere(`LOWER(airport.name) LIKE :contains ESCAPE '\\'`, {
              contains: `%${literal}%`,
            }),
        ),
      );
    }
    const [airports, total] = await query
      .orderBy('airport.code', 'ASC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { airports, total };
  }

  async lockAirport(tx: Tx, code: string): Promise<AirportRecord | null> {
    // Row locks cannot serialize creation of a previously unknown airport code.
    await tx.query('SELECT pg_advisory_xact_lock(179470, hashtext($1))', [code]);
    return tx.findOneBy(AirportEntity, { code });
  }

  async deleteAirport(
    tx: Tx,
    code: string,
  ): Promise<Result<void, 'AIRPORT_NOT_FOUND' | 'AIRPORT_IN_USE'>> {
    try {
      const deleted = await tx.delete(AirportEntity, { code });
      return deleted.affected ? ok(undefined) : err('AIRPORT_NOT_FOUND');
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        ['23503', '23001'].includes((error.driverError as { code?: string }).code ?? '')
      ) {
        return err('AIRPORT_IN_USE');
      }
      throw error;
    }
  }

  async saveAirport(tx: Tx, airport: AirportRecord): Promise<void> {
    await tx.save(AirportEntity, { ...airport });
  }

  hasDeparturesFrom(tx: Tx, code: string): Promise<boolean> {
    return tx.exists(FlightEntity, { where: { originCode: code } });
  }

  async findAirlines(codes: readonly string[], tx = this.db): Promise<AirlineRecord[]> {
    if (codes.length === 0) return [];
    return tx.find(AirlineEntity, { where: { code: In([...codes]) } });
  }

  async findFares(flightIds: readonly string[], tx = this.db): Promise<FareRecord[]> {
    if (flightIds.length === 0) return [];
    const rows = await tx.find(FlightFareEntity, { where: { flightId: In([...flightIds]) } });
    return rows.map(toFareRecord);
  }

  async findFare(tx: Tx, flightId: string, cabin: Cabin): Promise<FareRecord | null> {
    const row = await tx.findOne(FlightFareEntity, { where: { flightId, cabin } });
    return row ? toFareRecord(row) : null;
  }

  async saveFare(tx: Tx, fare: FareRecord): Promise<void> {
    await tx.upsert(
      FlightFareEntity,
      {
        flightId: fare.flightId,
        cabin: fare.cabin,
        amountMinor: fare.fare.amountMinor,
        currency: fare.fare.currency,
      },
      ['flightId', 'cabin'],
    );
  }
}

function toFlight(row: FlightEntity): Flight {
  const route = Route.between(AirportCode.of(row.originCode), AirportCode.of(row.destinationCode));
  if (!route.ok) throw new Error(`Stored flight ${row.id} has the same origin and destination`);
  return Flight.restore({
    id: row.id,
    number: FlightNumber.of(row.flightNumber),
    airlineCode: row.airlineCode,
    route: route.value,
    scheduledDepartureUtc: row.scheduledDepartureUtc,
    scheduledArrivalUtc: row.scheduledArrivalUtc,
    departureLocalDate: row.departureLocalDate,
    estimatedDepartureUtc: row.estimatedDepartureUtc,
    status: parseFlightStatus(row.status),
    cancelReason: row.cancelReason,
  });
}

function toRow(flight: Flight): Partial<FlightEntity> {
  return {
    ...(flight.id ? { id: flight.id } : {}),
    flightNumber: flight.number.value,
    airlineCode: flight.airlineCode,
    originCode: flight.route.origin.value,
    destinationCode: flight.route.destination.value,
    scheduledDepartureUtc: flight.scheduledDepartureUtc,
    scheduledArrivalUtc: flight.scheduledArrivalUtc,
    departureLocalDate: flight.departureLocalDate,
    estimatedDepartureUtc: flight.estimatedDepartureUtc,
    status: flight.status,
    cancelReason: flight.cancelReason,
  };
}

function toFareRecord(row: FlightFareEntity): FareRecord {
  return {
    flightId: row.flightId,
    cabin: row.cabin,
    fare: money(row.amountMinor, row.currency),
  };
}
