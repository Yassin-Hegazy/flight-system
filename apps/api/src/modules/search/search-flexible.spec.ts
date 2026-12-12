import { describe, expect, it } from 'vitest';
import type { FlightInfo } from '../flight-catalog/index';
import { SearchFlexibleDates } from './search-flexible-dates';
import { SearchOneWay } from './search-one-way';
import {
  CatalogStub,
  fixedClock,
  flexibleCriteria,
  flight,
  InventoryStub,
  NOW,
  registry,
} from './test-support';

/**
 * US-FS-07: a flexible-date search compares the best flight on each day of a range. A day with no
 * flights is reported as such, never as an error.
 */

function flexibleSearch(flights: FlightInfo[] = []) {
  const catalog = new CatalogStub(flights);
  const inventory = new InventoryStub({}, 50);
  const oneWay = new SearchOneWay(catalog, inventory, registry(), fixedClock(NOW));
  const flexible = new SearchFlexibleDates(catalog, oneWay, registry(), fixedClock(NOW));
  return flexible;
}

const cheapMorning = () =>
  flight({
    id: 'day10-cheap',
    number: 'MS100',
    departs: '2026-12-10T05:00:00Z',
    fares: { ECONOMY: 8000 },
  });

const dearEvening = () =>
  flight({
    id: 'day10-dear',
    number: 'MS200',
    departs: '2026-12-10T15:00:00Z',
    fares: { ECONOMY: 12000 },
  });

const day12 = () =>
  flight({
    id: 'day12',
    number: 'MS300',
    departs: '2026-12-12T05:00:00Z',
    fares: { ECONOMY: 15000 },
  });

describe('US-FS-07 flexible dates', () => {
  it('US-FS-07-T01 returns one entry per day, in calendar order, with the best flight and count', async () => {
    const search = flexibleSearch([cheapMorning(), dearEvening(), day12()]);

    const result = await search.execute(flexibleCriteria());

    if (!result.ok) throw new Error(result.error);
    expect(result.value.days.map((day) => day.date)).toEqual([
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ]);
    expect(result.value.days.map((day) => day.total)).toEqual([2, 0, 1]);
    expect(result.value.days.map((day) => day.best?.flightId ?? null)).toEqual([
      'day10-cheap',
      null,
      'day12',
    ]);
    expect(result.value.sort).toBe('PRICE');
  });

  it('US-FS-07-T02 the best flight follows the chosen sort', async () => {
    const search = flexibleSearch([cheapMorning(), dearEvening()]);

    const result = await search.execute(
      flexibleCriteria({ dateFrom: '2026-12-10', dateTo: '2026-12-10', sort: 'DEPARTURE_TIME' }),
    );

    if (!result.ok) throw new Error(result.error);
    expect(result.value.days[0].best?.flightId).toBe('day10-cheap');
  });

  it('US-FS-07-T03 a single-day range is one day', async () => {
    const search = flexibleSearch([cheapMorning()]);

    const result = await search.execute(
      flexibleCriteria({ dateFrom: '2026-12-10', dateTo: '2026-12-10' }),
    );

    if (!result.ok) throw new Error(result.error);
    expect(result.value.days).toHaveLength(1);
  });

  it('US-FS-07-T04 a range longer than 7 days is refused', async () => {
    const search = flexibleSearch([cheapMorning()]);

    const result = await search.execute(
      flexibleCriteria({ dateFrom: '2026-12-10', dateTo: '2026-12-17' }),
    );

    expect(result).toEqual({ ok: false, error: 'DATE_RANGE_TOO_LONG' });
  });

  it('US-FS-07-T05 a last date before the first is refused', async () => {
    const search = flexibleSearch([cheapMorning()]);

    const result = await search.execute(
      flexibleCriteria({ dateFrom: '2026-12-12', dateTo: '2026-12-10' }),
    );

    expect(result).toEqual({ ok: false, error: 'INVALID_DATE_RANGE' });
  });

  it('US-FS-07-T06 a first date in the past is refused', async () => {
    const search = flexibleSearch([cheapMorning()]);

    const result = await search.execute(
      flexibleCriteria({ dateFrom: '2026-12-09', dateTo: '2026-12-10' }),
    );

    expect(result).toEqual({ ok: false, error: 'DATE_IN_PAST' });
  });

  it('US-FS-07-T07 exactly 7 days is allowed', async () => {
    const search = flexibleSearch([cheapMorning()]);

    const result = await search.execute(
      flexibleCriteria({ dateFrom: '2026-12-10', dateTo: '2026-12-16' }),
    );

    if (!result.ok) throw new Error(result.error);
    expect(result.value.days).toHaveLength(7);
  });
});
