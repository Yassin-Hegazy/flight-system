import { describe, expect, it, vi } from 'vitest';
import type { Tx } from '../../shared/db';
import { money } from '../../shared/money';
import type { Clock } from '../../shared/time';
import { Flight, type NewFlight } from './flight';
import { FlightStatus } from './flight-status';
import { FlightCatalogService } from './flight-catalog.service';
import { InMemoryCatalogRepository } from './in-memory-catalog.repository';
import { AirportCode, Route } from './value-objects';

const TX = {} as Tx;
const NOW = new Date('2026-11-01T00:00:00Z');
const clock: Clock = { now: () => NOW };

function catalogWithReferenceData() {
  const repository = new InMemoryCatalogRepository()
    .addAirline({ code: 'MS', name: 'EgyptAir' })
    .addAirport({
      code: 'CAI',
      name: 'Cairo International',
      city: 'Cairo',
      country: 'Egypt',
      timezone: 'Africa/Cairo',
    })
    .addAirport({
      code: 'LHR',
      name: 'Heathrow',
      city: 'London',
      country: 'United Kingdom',
      timezone: 'Europe/London',
    });
  return { repository, service: new FlightCatalogService(repository, clock) };
}

const cairoToLondon = (overrides: Partial<NewFlight> = {}): NewFlight => ({
  flightNumber: 'MS777',
  airlineCode: 'MS',
  originCode: 'CAI',
  destinationCode: 'LHR',
  scheduledDepartureUtc: new Date('2026-12-10T07:00:00Z'),
  scheduledArrivalUtc: new Date('2026-12-10T12:00:00Z'),
  fares: { ECONOMY: money(10000, 'EGP'), BUSINESS: money(40000, 'EGP') },
  ...overrides,
});

function scheduled(input: NewFlight): Flight {
  const result = Flight.schedule(input, {
    now: NOW,
    timeZoneOf: () => 'Africa/Cairo',
    airlineExists: () => true,
  });
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe('US-FL-01 View flight details (Catalog service)', () => {
  it('US-FL-01-T03 an unknown flight ID is not found, never fabricated data', async () => {
    const { service } = catalogWithReferenceData();
    expect(await service.getFlight('00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('US-FL-01-T04 returns only the requested flight, with only its own fares', async () => {
    const { repository, service } = catalogWithReferenceData();
    const first = repository.addFlight(scheduled(cairoToLondon()));
    const second = repository.addFlight(scheduled(cairoToLondon({ flightNumber: 'MS779' })));
    await repository.saveFare(TX, {
      flightId: first,
      cabin: 'ECONOMY',
      fare: money(10000, 'EGP'),
    });
    await repository.saveFare(TX, {
      flightId: second,
      cabin: 'ECONOMY',
      fare: money(99900, 'EGP'),
    });

    const info = await service.getFlight(first);

    expect(info?.id).toBe(first);
    expect(info?.flightNumber).toBe('MS777');
    expect(info?.fares.ECONOMY).toEqual(money(10000, 'EGP'));
  });
});

describe('US-FL-02 See current flight status (Catalog service)', () => {
  it('US-FL-02-T03 a delayed flight shows the new estimated time beside the original', async () => {
    const { repository, service } = catalogWithReferenceData();
    const flight = scheduled(cairoToLondon());
    const delay = flight.changeStatus(FlightStatus.Delayed, new Date('2026-12-10T09:30:00Z'));
    if (!delay.ok) throw new Error(delay.error);
    const id = repository.addFlight(flight);

    const info = await service.getFlight(id);

    expect(info?.status).toBe(FlightStatus.Delayed);
    expect(info?.scheduledDepartureLocal).toBe('2026-12-10T09:00+02:00');
    expect(info?.estimatedDepartureLocal).toBe('2026-12-10T11:30+02:00');
  });
});

describe('US-AD-01 flight schedule rules (Catalog)', () => {
  it('US-AD-01-T03 rejects a flight whose origin equals its destination', async () => {
    const { service } = catalogWithReferenceData();
    const result = await service.createFlight(TX, cairoToLondon({ destinationCode: 'CAI' }));
    expect(result).toEqual({ ok: false, error: 'SAME_AIRPORT' });
  });

  it('US-AD-01-T12 rejects a flight to or from an airport the Catalog does not know', async () => {
    const { service } = catalogWithReferenceData();
    const result = await service.createFlight(TX, cairoToLondon({ destinationCode: 'JFK' }));
    expect(result).toEqual({ ok: false, error: 'UNKNOWN_AIRPORT' });
  });

  it('US-AD-01-T13 records the departure date at the origin, not the UTC date', async () => {
    const { repository, service } = catalogWithReferenceData();
    // 22:30 UTC on 9 December is 00:30 on 10 December in Cairo.
    const result = await service.createFlight(
      TX,
      cairoToLondon({
        scheduledDepartureUtc: new Date('2026-12-09T22:30:00Z'),
        scheduledArrivalUtc: new Date('2026-12-10T03:30:00Z'),
      }),
    );
    if (!result.ok) throw new Error(result.error);
    expect((await repository.findFlight(result.value))?.departureLocalDate).toBe('2026-12-10');
  });
});

describe('US-AD-01 a new flight carries its airline and both cabin fares', () => {
  it('US-AD-01-T14 rejects an airline the Catalog does not know', async () => {
    const { service } = catalogWithReferenceData();
    const result = await service.createFlight(
      TX,
      cairoToLondon({ flightNumber: 'XX123', airlineCode: 'XX' }),
    );
    expect(result).toEqual({ ok: false, error: 'UNKNOWN_AIRLINE' });
  });

  it('US-AD-01-T15 stores the ECONOMY and BUSINESS fares with the new flight', async () => {
    const { service } = catalogWithReferenceData();
    const created = await service.createFlight(TX, cairoToLondon());
    if (!created.ok) throw new Error(created.error);
    expect((await service.getFlight(created.value))?.fares).toEqual({
      ECONOMY: money(10000, 'EGP'),
      BUSINESS: money(40000, 'EGP'),
    });
  });

  it('US-AD-01-T16 rejects a missing fare, and a fare that is not a positive whole amount', async () => {
    const { service } = catalogWithReferenceData();
    const economyOnly = { ECONOMY: money(10000, 'EGP') } as NewFlight['fares'];
    expect(await service.createFlight(TX, cairoToLondon({ fares: economyOnly }))).toEqual({
      ok: false,
      error: 'MISSING_FARE',
    });
    for (const amountMinor of [0, -100, 99.5]) {
      const fares = {
        ECONOMY: { amountMinor, currency: 'EGP' },
        BUSINESS: money(40000, 'EGP'),
      };
      expect(await service.createFlight(TX, cairoToLondon({ fares }))).toEqual({
        ok: false,
        error: 'FARE_NOT_POSITIVE',
      });
    }
  });
});

describe('Administration commands on the Catalog (US-AD stories)', () => {
  it('US-AD-02-T01 changes a status and returns the previous one; an unknown flight is reported', async () => {
    const { repository, service } = catalogWithReferenceData();
    const id = repository.addFlight(scheduled(cairoToLondon()));

    expect(await service.changeStatus(TX, id, FlightStatus.Boarding)).toEqual({
      ok: true,
      value: FlightStatus.Scheduled,
    });
    expect((await repository.findFlight(id))?.status).toBe(FlightStatus.Boarding);
    expect(await service.changeStatus(TX, 'missing', FlightStatus.Boarding)).toEqual({
      ok: false,
      error: 'FLIGHT_NOT_FOUND',
    });
  });

  it('US-AD-02-T02 an illegal status change leaves the stored flight untouched', async () => {
    const { repository, service } = catalogWithReferenceData();
    const id = repository.addFlight(scheduled(cairoToLondon()));

    expect(await service.changeStatus(TX, id, FlightStatus.Arrived)).toEqual({
      ok: false,
      error: 'INVALID_TRANSITION',
    });
    expect((await repository.findFlight(id))?.status).toBe(FlightStatus.Scheduled);
  });

  it('US-AD-03-T12 sets a fare, returning the fare it replaced', async () => {
    const { repository, service } = catalogWithReferenceData();
    const created = await service.createFlight(TX, cairoToLondon());
    if (!created.ok) throw new Error(created.error);

    expect(await service.setFare(TX, created.value, 'ECONOMY', money(12000, 'EGP'))).toEqual({
      ok: true,
      value: money(10000, 'EGP'),
    });
    expect((await repository.findFare(TX, created.value, 'ECONOMY'))?.fare).toEqual(
      money(12000, 'EGP'),
    );
  });

  it('US-AD-03-T13 rejects a fare for an unknown flight, or one that is not a positive whole amount', async () => {
    const { repository, service } = catalogWithReferenceData();
    const id = repository.addFlight(scheduled(cairoToLondon()));

    expect(await service.setFare(TX, 'missing', 'ECONOMY', money(100, 'EGP'))).toEqual({
      ok: false,
      error: 'FLIGHT_NOT_FOUND',
    });
    expect(await service.setFare(TX, id, 'ECONOMY', { amountMinor: 0, currency: 'EGP' })).toEqual({
      ok: false,
      error: 'INVALID_FARE',
    });
  });

  it('US-AD-06-T02 an airport code that is not 3 letters is rejected', async () => {
    const { service } = catalogWithReferenceData();
    expect(
      await service.upsertAirport(TX, {
        code: 'CAIRO',
        name: 'Cairo International',
        city: 'Cairo',
        country: 'Egypt',
        timezone: 'Africa/Cairo',
      }),
    ).toEqual({ ok: false, error: 'INVALID_AIRPORT_CODE' });
  });

  it('US-AD-06-T03 refuses to change the timezone of an airport flights depart from', async () => {
    const { service } = catalogWithReferenceData();
    const created = await service.createFlight(TX, cairoToLondon());
    if (!created.ok) throw new Error(created.error);
    const cairo = { code: 'CAI', name: 'Cairo International', city: 'Cairo', country: 'Egypt' };

    expect(await service.upsertAirport(TX, { ...cairo, timezone: 'Europe/London' })).toEqual({
      ok: false,
      error: 'TIMEZONE_IN_USE',
    });
    expect(
      await service.upsertAirport(TX, { ...cairo, name: 'Cairo Intl', timezone: 'Africa/Cairo' }),
    ).toEqual({ ok: true, value: 'CAI' });
  });

  it('US-AD-06-T04 a timezone may change while no flight departs from the airport', async () => {
    const { service } = catalogWithReferenceData();
    const created = await service.createFlight(TX, cairoToLondon());
    if (!created.ok) throw new Error(created.error);

    expect(
      await service.upsertAirport(TX, {
        code: 'LHR',
        name: 'Heathrow',
        city: 'London',
        country: 'United Kingdom',
        timezone: 'Europe/Dublin',
      }),
    ).toEqual({ ok: true, value: 'LHR' });
  });

  it('US-FS-04-T07 prices a party through the Catalog boundary from loaded flight data', async () => {
    const { service } = catalogWithReferenceData();
    const created = await service.createFlight(TX, cairoToLondon());
    if (!created.ok) throw new Error(created.error);
    const info = await service.getFlight(created.value);
    if (!info) throw new Error('flight not found');

    const quote = service.priceParty(info, 'BUSINESS', { adults: 1, children: 1 });

    expect(quote.ok && quote.value.total).toEqual(money(70000, 'EGP'));
    expect(service.isBookable(info, NOW)).toBe(true);
  });
});

describe('US-FL-03 airport suggestions (Catalog service)', () => {
  it('US-FL-03-T07 trims the query and returns only the suggestion fields', async () => {
    const { service } = catalogWithReferenceData();
    expect(await service.searchAirports('  lhr ')).toEqual([
      { code: 'LHR', name: 'Heathrow', city: 'London', country: 'United Kingdom' },
    ]);
    expect(await service.searchAirports(' c ')).toEqual([]);
  });

  /** The airports a visitor means, among others that only share some letters. */
  function catalogWithSeveralCities() {
    const { repository, service } = catalogWithReferenceData();
    const add = (code: string, city: string, name: string) =>
      repository.addAirport({ code, city, name, country: 'Somewhere', timezone: 'UTC' });
    add('ELS', 'East London', 'King Phalo Airport');
    add('LGW', 'London', 'Gatwick Airport');
    add('STN', 'London, Essex', 'London Stansted Airport');
    add('LTN', 'Luton, Luton', 'London Luton Airport');
    add('SYD', 'Sydney (Mascot)', 'Sydney Kingsford Smith International Airport');
    add('GRU', 'São Paulo', 'Guarulhos International Airport');
    add('LCJ', 'Łódź', 'Łódź Władysław Reymont Airport');
    add('XIY', "Xi'an", "Xi'an Xianyang International Airport");
    add('FKI', 'Kisangani', 'Bangoka International Airport');
    add('SFO', 'San Francisco', 'San Francisco International Airport');
    add('SAN', 'San Diego', 'San Diego International Airport');
    for (const [originCode, count] of [
      ['LHR', 3],
      ['LGW', 1],
      ['SFO', 2],
    ] as const) {
      for (let day = 10; day < 10 + count; day += 1) {
        repository.addFlight(
          scheduled(
            cairoToLondon({
              originCode,
              destinationCode: 'CAI',
              scheduledDepartureUtc: new Date(`2026-12-${day}T07:00:00Z`),
              scheduledArrivalUtc: new Date(`2026-12-${day}T12:00:00Z`),
            }),
          ),
        );
      }
    }
    return async (query: string) =>
      (await service.searchAirports(query)).map((airport) => airport.code);
  }

  it('US-FL-03-T10 the city typed comes first, its busiest airport before the others', async () => {
    const suggest = catalogWithSeveralCities();
    expect(await suggest('London')).toEqual(['LHR', 'LGW', 'STN', 'ELS', 'LTN']);
  });

  it('US-FL-03-T11 cities that start with the text come before those that contain it', async () => {
    const suggest = catalogWithSeveralCities();
    expect(await suggest('san')).toEqual(['SAN', 'SFO', 'FKI']);
    expect(await suggest('san f')).toEqual(['SFO']);
  });

  it('US-FL-03-T12 accents, apostrophes and what stands in brackets do not matter', async () => {
    const suggest = catalogWithSeveralCities();
    expect(await suggest('sao paulo')).toEqual(['GRU']);
    expect(await suggest('São Paulo')).toEqual(['GRU']);
    expect(await suggest('lodz')).toEqual(['LCJ']);
    expect(await suggest('xian')).toEqual(['XIY']);
    expect(await suggest('sydney mascot')).toEqual(['SYD']);
    expect(await suggest(' -- ')).toEqual([]);
  });

  it('US-FL-03-T08 getAirports returns the known airports with their time zones in one query', async () => {
    const { repository, service } = catalogWithReferenceData();
    const findAirports = vi.spyOn(repository, 'findAirports');

    const airports = await service.getAirports(['cai', 'LHR', 'XXX', 'CAI']);

    expect(airports).toEqual(
      expect.arrayContaining([
        { code: 'CAI', name: 'Cairo International', city: 'Cairo', timezone: 'Africa/Cairo' },
        { code: 'LHR', name: 'Heathrow', city: 'London', timezone: 'Europe/London' },
      ]),
    );
    expect(airports).toHaveLength(2);
    expect(findAirports).toHaveBeenCalledTimes(1);
  });

  it('US-FL-03-T09 getAirports with no codes answers without a query', async () => {
    const { repository, service } = catalogWithReferenceData();
    const findAirports = vi.spyOn(repository, 'findAirports');

    expect(await service.getAirports([])).toEqual([]);
    expect(findAirports).not.toHaveBeenCalled();
  });
});

describe('NFR-PERF-01 search loads reference data in a fixed number of queries', () => {
  it('NFR-PERF-01-T01 50 results need one query each for airports, airlines and fares', async () => {
    const { repository, service } = catalogWithReferenceData();
    for (let i = 0; i < 50; i += 1) {
      repository.addFlight(
        scheduled(
          cairoToLondon({
            flightNumber: `MS${100 + i}`,
            scheduledDepartureUtc: new Date(Date.UTC(2026, 11, 10, 0, i)),
            scheduledArrivalUtc: new Date(Date.UTC(2026, 11, 10, 5, i)),
          }),
        ),
      );
    }
    const findAirports = vi.spyOn(repository, 'findAirports');
    const findFares = vi.spyOn(repository, 'findFares');
    const findAirlines = vi.spyOn(repository, 'findAirlines');
    const route = Route.between(AirportCode.of('CAI'), AirportCode.of('LHR'));
    if (!route.ok) throw new Error(route.error);

    const results = await service.findFlights(route.value, '2026-12-10');

    expect(results).toHaveLength(50);
    expect(findAirports).toHaveBeenCalledTimes(1);
    expect(findAirlines).toHaveBeenCalledTimes(1);
    expect(findFares).toHaveBeenCalledTimes(1);
  });
});

describe('US-AD-05 Administrators read the flight list (Catalog service)', () => {
  function threeFlights() {
    const catalog = catalogWithReferenceData();
    catalog.repository.addAirport({
      code: 'DXB',
      name: 'Dubai International',
      city: 'Dubai',
      country: 'United Arab Emirates',
      timezone: 'Asia/Dubai',
    });
    const late = catalog.repository.addFlight(
      scheduled(
        cairoToLondon({
          flightNumber: 'MS779',
          scheduledDepartureUtc: new Date('2026-12-12T07:00:00Z'),
          scheduledArrivalUtc: new Date('2026-12-12T12:00:00Z'),
        }),
      ),
    );
    const early = catalog.repository.addFlight(scheduled(cairoToLondon()));
    const dubai = catalog.repository.addFlight(
      scheduled(
        cairoToLondon({
          flightNumber: 'MS910',
          destinationCode: 'DXB',
          scheduledDepartureUtc: new Date('2026-12-11T07:00:00Z'),
          scheduledArrivalUtc: new Date('2026-12-11T10:30:00Z'),
        }),
      ),
    );
    return { ...catalog, early, dubai, late };
  }

  it('US-AD-05-T05 lists every flight by departure time, a page at a time, with the total', async () => {
    const { service, early, dubai, late } = threeFlights();

    const first = await service.listFlights({}, { page: 1, pageSize: 2 });
    expect(first.total).toBe(3);
    expect(first.items.map((flight) => flight.id)).toEqual([early, dubai]);
    expect(first.items[1].destination.city).toBe('Dubai');

    const second = await service.listFlights({}, { page: 2, pageSize: 2 });
    expect(second.items.map((flight) => flight.id)).toEqual([late]);
  });

  it('US-AD-05-T06 filters by route, flight number, status and a departure window', async () => {
    const { service, early, dubai, late } = threeFlights();
    await service.changeStatus(TX, late, FlightStatus.Delayed, new Date('2026-12-12T09:00:00Z'));
    const ids = async (filter: Parameters<typeof service.listFlights>[0]) =>
      (await service.listFlights(filter, { page: 1, pageSize: 20 })).items.map(({ id }) => id);

    expect(await ids({ destination: 'DXB' })).toEqual([dubai]);
    expect(await ids({ origin: 'CAI', destination: 'LHR' })).toEqual([early, late]);
    expect(await ids({ flightNumber: 'ms779' })).toEqual([late]);
    expect(await ids({ status: FlightStatus.Delayed })).toEqual([late]);
    expect(
      await ids({
        departingFrom: new Date('2026-12-11T00:00:00Z'),
        departingBefore: new Date('2026-12-12T00:00:00Z'),
      }),
    ).toEqual([dubai]);
  });
});

describe('US-AD-06 Administrators read the airport list (Catalog service)', () => {
  it('US-AD-06-T09 lists airports by code, a page at a time, and narrows by code, city or name', async () => {
    const { repository, service } = catalogWithReferenceData();
    repository.addAirport({
      code: 'ALY',
      name: 'El Nouzha',
      city: 'Alexandria',
      country: 'Egypt',
      timezone: 'Africa/Cairo',
    });

    const first = await service.listAirports(undefined, { page: 1, pageSize: 2 });
    expect(first.total).toBe(3);
    expect(first.items.map(({ code }) => code)).toEqual(['ALY', 'CAI']);
    expect(first.items[0]).toEqual({
      code: 'ALY',
      name: 'El Nouzha',
      city: 'Alexandria',
      country: 'Egypt',
      timezone: 'Africa/Cairo',
    });
    const second = await service.listAirports(undefined, { page: 2, pageSize: 2 });
    expect(second.items.map(({ code }) => code)).toEqual(['LHR']);

    const codes = async (query: string) =>
      (await service.listAirports(query, { page: 1, pageSize: 20 })).items.map(({ code }) => code);
    expect(await codes('lhr')).toEqual(['LHR']);
    expect(await codes('london')).toEqual(['LHR']);
    expect(await codes('nouzha')).toEqual(['ALY']);
    expect(await codes('50%')).toEqual([]);
  });
});
