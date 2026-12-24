import { describe, expect, it, vi } from 'vitest';
import { money } from '../../shared/money';
import {
  expectOk,
  flight,
  HEATHROW,
  ISTANBUL,
  CAIRO,
  criteria,
  ids,
  searchWith,
} from './test-support';

/**
 * US-FS-08: one-stop itineraries through a hub. The direct flight stays available, and the
 * connection is only offered when the traveler opts in.
 */

const firstLeg = () =>
  flight({
    id: 'cai-ist',
    number: 'MS701',
    origin: CAIRO,
    destination: ISTANBUL,
    departs: '2026-12-10T07:00:00Z',
    durationMinutes: 120,
    fares: { ECONOMY: 40000 },
  });

const secondLeg = () =>
  flight({
    id: 'ist-lhr',
    number: 'BA675',
    origin: ISTANBUL,
    destination: HEATHROW,
    departs: '2026-12-10T10:00:00Z',
    durationMinutes: 240,
    fares: { ECONOMY: 50000 },
  });

const direct = () =>
  flight({
    id: 'cai-lhr',
    number: 'MS777',
    departs: '2026-12-10T09:00:00Z',
    durationMinutes: 300,
    fares: { ECONOMY: 120000 },
  });

const LATE_FIRST_LEG = {
  number: 'MS702',
  destination: ISTANBUL,
  departs: '2026-12-10T21:00:00Z',
  durationMinutes: 14 * 60,
};
const LATE_SECOND_LEG = {
  number: 'BA676',
  origin: ISTANBUL,
  departs: '2026-12-12T10:00:00Z',
  durationMinutes: 240,
};

const setup = () =>
  searchWith({
    flights: [firstLeg(), secondLeg(), direct()],
    airports: [CAIRO, ISTANBUL, HEATHROW],
  });

describe('US-FS-08 one-stop connections', () => {
  it('US-FS-08-T01 connections are off by default: only the direct flight is returned', async () => {
    const { search } = setup();

    const page = await expectOk(search.execute(criteria()));

    expect(ids(page)).toEqual(['cai-lhr']);
  });

  it('US-FS-08-T02 with connections=true the two-leg itinerary joins the direct flight', async () => {
    const { search } = setup();

    const page = await expectOk(search.execute(criteria({ connections: true, sort: 'PRICE' })));

    // The connection is cheaper, so PRICE puts it first; both itineraries are present.
    expect(ids(page)).toEqual(['cai-ist~ist-lhr', 'cai-lhr']);
    const connection = page.items[0];
    expect(connection.stops).toBe(1);
    expect(connection.legs.map((leg) => leg.flightId)).toEqual(['cai-ist', 'ist-lhr']);
    expect(connection.total).toEqual(money(90000, 'EGP'));
    expect(connection.adultFare).toEqual(money(90000, 'EGP'));
    expect(connection.durationMinutes).toBe(420);
    expect([connection.origin.code, connection.destination.code]).toEqual(['CAI', 'LHR']);
  });

  it('US-FS-08-T03 the itinerary breakdown adds up to its total', async () => {
    const { search } = setup();

    const page = await expectOk(
      search.execute(criteria({ connections: true, passengers: { adults: 2, children: 1 } })),
    );
    const connection = page.items.find((item) => item.stops === 1);

    expect(connection).toBeDefined();
    const lines = connection!.breakdown;
    expect(lines.reduce((sum, line) => sum + line.amount.amountMinor, 0)).toBe(
      connection!.total.amountMinor,
    );
  });

  it('US-FS-08-T04 a layover under 45 minutes is not a valid connection', async () => {
    const tight = flight({
      id: 'ist-lhr-tight',
      number: 'BA676',
      origin: ISTANBUL,
      destination: HEATHROW,
      departs: '2026-12-10T09:30:00Z',
      durationMinutes: 240,
      fares: { ECONOMY: 50000 },
    });
    const { search } = searchWith({
      flights: [firstLeg(), tight, direct()],
      airports: [CAIRO, ISTANBUL, HEATHROW],
    });

    const page = await expectOk(search.execute(criteria({ connections: true })));

    expect(ids(page)).toEqual(['cai-lhr']);
  });

  it('US-FS-08-T05 a second leg leaving another airport does not connect', async () => {
    const elsewhere = flight({
      id: 'cdg-lhr',
      number: 'AF1',
      origin: { code: 'CDG', name: 'Charles de Gaulle', city: 'Paris', timezone: 'Europe/Paris' },
      destination: HEATHROW,
      departs: '2026-12-10T10:00:00Z',
      durationMinutes: 80,
      fares: { ECONOMY: 50000 },
    });
    const { search } = searchWith({
      flights: [firstLeg(), elsewhere, direct()],
      airports: [CAIRO, ISTANBUL, HEATHROW],
    });

    const page = await expectOk(search.execute(criteria({ connections: true })));

    expect(ids(page)).toEqual(['cai-lhr']);
  });

  it('US-FS-08-T06 sorting by STOPS puts the nonstop flight first', async () => {
    const { search } = setup();

    const page = await expectOk(search.execute(criteria({ connections: true, sort: 'STOPS' })));

    expect(page.items.map((item) => item.stops)).toEqual([0, 1]);
    expect(page.sort).toBe('STOPS');
  });

  it('US-FS-08-T07 an unbookable second leg drops the whole itinerary', async () => {
    const { search } = searchWith({
      flights: [firstLeg(), secondLeg(), direct()],
      airports: [CAIRO, ISTANBUL, HEATHROW],
      seats: { 'ist-lhr': 0 },
    });

    const page = await expectOk(search.execute(criteria({ connections: true })));

    expect(ids(page)).toEqual(['cai-lhr']);
  });

  /** Cairo to `count` hubs, one flight each, an hour apart; only the last hub flies on to London. */
  const manyHubs = (count: number) => {
    const hubs = Array.from({ length: count }, (_, index) => ({
      ...ISTANBUL,
      code: `H${String.fromCharCode(65 + index)}B`,
    }));
    const first = hubs.map((destination, index) =>
      flight({
        id: `cai-${destination.code}`,
        number: `MS${800 + index}`,
        destination,
        departs: new Date(Date.UTC(2026, 11, 10, 4 + index)).toISOString(),
        durationMinutes: 60,
      }),
    );
    const onward = flight({
      id: 'last-lhr',
      number: 'BA900',
      origin: hubs[count - 1],
      departs: '2026-12-10T22:00:00Z',
      durationMinutes: 120,
    });
    return searchWith({ flights: [...first, onward], airports: [CAIRO, HEATHROW, ...hubs] });
  };

  it('US-FS-08-T15 every hub is tried, not only the first ones to leave', async () => {
    const { search } = manyHubs(14);

    const page = await expectOk(search.execute(criteria({ connections: true })));

    expect(ids(page)).toEqual(['cai-HNB~last-lhr']);
  });

  it('US-FS-08-T16 the second legs are one Catalog read, however many hubs there are', async () => {
    const { search, catalog } = manyHubs(14);
    const seconds = vi.spyOn(catalog, 'findFlightsInto');
    const byRoute = vi.spyOn(catalog, 'findFlights');

    await expectOk(search.execute(criteria({ connections: true })));

    expect(seconds).toHaveBeenCalledTimes(1);
    // The direct route only.
    expect(byRoute).toHaveBeenCalledTimes(1);
  });

  it('US-FS-08-T17 a long first leg still connects to a flight two calendar days later', async () => {
    const { search } = searchWith({
      flights: [
        // Leaves Cairo late on the 10th and lands on the 11th at 14:00 in Istanbul.
        flight({ ...LATE_FIRST_LEG, id: 'late-first' }),
        // 23 hours later: the 12th in Istanbul.
        flight({ ...LATE_SECOND_LEG, id: 'late-second' }),
      ],
      airports: [CAIRO, ISTANBUL, HEATHROW],
    });

    const page = await expectOk(search.execute(criteria({ connections: true })));

    expect(ids(page)).toEqual(['late-first~late-second']);
  });

  it('FR-2 a connection reports the tighter leg, so the party fits every flight', async () => {
    const { search } = searchWith({
      flights: [firstLeg(), secondLeg(), direct()],
      airports: [CAIRO, ISTANBUL, HEATHROW],
      seats: { 'cai-ist': 12, 'ist-lhr': 4 },
    });

    const page = await expectOk(search.execute(criteria({ connections: true })));
    const connection = page.items.find((item) => item.stops === 1);

    expect(connection?.availableSeats).toBe(4);
  });
});
