import { Inject, Injectable } from '@nestjs/common';
import { err, ok, type Result } from '../../shared/result';
import { CLOCK, type Clock } from '../../shared/time';
import { CATALOG_API, type CatalogApi } from '../flight-catalog/index';
import {
  checkAirportsAndDateRange,
  checkFlexibleCriteria,
  datesBetween,
} from './criteria-validator';
import type {
  FlexibleDateCriteria,
  FlexibleDatePage,
  ResultPage,
  SearchError,
} from './search-api';
import { SearchOneWay } from './search-one-way';
import { SortRegistry } from './sorting/sort-registry';

/**
 * US-FS-07: a flexible-date search runs the one-way pipeline for each day in the range and keeps
 * the best result under the chosen sort. A day with no flights is a day with `best: null`, never
 * an error, so the traveler can see which dates are worth considering.
 *
 * The range is validated once here (a real, ordered range of at most a week), then each day is a
 * normal search, including the same filters, sort and optional connections (US-FS-08).
 */
@Injectable()
export class SearchFlexibleDates {
  constructor(
    @Inject(CATALOG_API) private readonly catalog: CatalogApi,
    private readonly oneWay: SearchOneWay,
    private readonly sorts: SortRegistry,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(
    criteria: FlexibleDateCriteria,
  ): Promise<Result<FlexibleDatePage, SearchError>> {
    const checked = checkFlexibleCriteria(criteria, this.sorts);
    if (!checked.ok) return checked;

    const airports = await this.catalog.getAirports([
      criteria.origin.value,
      criteria.destination.value,
    ]);
    const invalid = checkAirportsAndDateRange(criteria, airports, this.clock.now());
    if (invalid) return err(invalid);

    const dates = datesBetween(criteria.dateFrom, criteria.dateTo);
    const outcomes = await Promise.all(
      dates.map((date) =>
        this.oneWay.execute({
          origin: criteria.origin,
          destination: criteria.destination,
          date,
          passengers: criteria.passengers,
          cabin: criteria.cabin,
          sort: criteria.sort,
          filters: criteria.filters,
          connections: criteria.connections,
          // Only the best row is needed; `total` still counts every match on that day.
          page: 1,
          pageSize: 1,
        }),
      ),
    );

    const pages: ResultPage[] = [];
    for (const outcome of outcomes) {
      if (!outcome.ok) return outcome;
      pages.push(outcome.value);
    }

    return ok({
      days: dates.map((date, index) => ({
        date,
        best: pages[index].items[0] ?? null,
        total: pages[index].total,
      })),
      sort: checked.value.sort.key,
      filters: checked.value.filters,
    });
  }
}
