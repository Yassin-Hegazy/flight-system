'use client';

import Link from 'next/link';
import { dayOf, describeLine, formatDuration, formatMoney, timeOf } from '@/lib/format';
import {
  type FlexibleDatePage,
  type ResultPage,
  type SearchResult,
  SORT_OPTIONS,
} from '@/lib/search-api';
import { INPUT_CLASS } from './field';

const BUTTON_CLASS =
  'h-11 cursor-pointer rounded-full border border-navy/25 px-5 text-sm font-bold hover:border-navy ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

interface ResultsSectionProps {
  /** "outbound", "inbound" or "flights": used for headings and element IDs. */
  id: string;
  title: string;
  page: ResultPage;
  sortParam: string;
  pageParam: string;
  onChange: (updates: Record<string, string | null>) => void;
  onClearFilters: () => void;
  /** adults, children, infants and cabin as a query string, carried to the flight and booking pages. */
  party: string;
  /** Round trip only: this list's chosen flight, and how to choose one. One-way lists book directly. */
  selection?: { selectedId: string | null; onSelect: (flightId: string) => void };
}

/**
 * One list of results. It only renders the ResultPage the API returned: the order, the count and
 * the prices all come from the API (pack section 10). Changing the sort or the page asks the API
 * again through the URL.
 */
export function ResultsSection(props: ResultsSectionProps) {
  const { id, title, page, sortParam, pageParam, onChange, onClearFilters, party, selection } =
    props;
  const headingId = `${id}-heading`;
  const filtered = Object.keys(page.filters).length > 0;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id={headingId} className="text-2xl font-extrabold">
            {title}
          </h2>
          <p role="status" className="text-[13px] font-semibold text-navy-soft">
            {page.total === 1 ? '1 flight' : `${page.total} flights`}
          </p>
        </div>
        <div className="flex flex-col gap-1 sm:w-56">
          <label htmlFor={`${id}-sort`} className="text-sm font-medium">
            Sort by
          </label>
          <select
            id={`${id}-sort`}
            value={page.sort}
            onChange={(event) => onChange({ [sortParam]: event.target.value, [pageParam]: null })}
            className={INPUT_CLASS}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {page.total === 0 ? (
        <EmptyState filtered={filtered} onClearFilters={onClearFilters} />
      ) : (
        <ol className="flex flex-col gap-3" aria-label={`${title} results`}>
          {page.items.map((result) => (
            <li key={result.flightId}>
              <ResultCard result={result} party={party} selection={selection} />
            </li>
          ))}
        </ol>
      )}

      {page.total > 0 && (
        <nav aria-label={`${title} pages`} className="flex items-center justify-between gap-2">
          <button
            type="button"
            className={BUTTON_CLASS}
            disabled={page.page <= 1}
            onClick={() => onChange({ [pageParam]: String(page.page - 1) })}
          >
            Previous
          </button>
          <span className="text-sm text-muted-foreground">Page {page.page}</span>
          <button
            type="button"
            className={BUTTON_CLASS}
            disabled={!page.hasNext}
            onClick={() => onChange({ [pageParam]: String(page.page + 1) })}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}

function EmptyState({
  filtered,
  onClearFilters,
}: {
  filtered: boolean;
  onClearFilters: () => void;
}) {
  if (!filtered) {
    return (
      <div className="rounded-card border border-dashed border-line bg-white p-6 text-center">
        <p className="font-medium">No flights on this day</p>
        <p className="text-sm text-muted-foreground">Try another date or route.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-line bg-white p-6 text-center">
      <p className="font-medium">No flights match these filters</p>
      <button type="button" className={BUTTON_CLASS} onClick={onClearFilters}>
        Clear filters
      </button>
    </div>
  );
}

const CABIN_LABEL = { ECONOMY: 'Economy', BUSINESS: 'Business' } as const;

const ACTION =
  'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-[13px] font-bold ' +
  'focus-visible:outline-navy';

interface ResultCardProps {
  result: SearchResult;
  party: string;
  selection?: ResultsSectionProps['selection'];
}

/** "Direct", "1 stop" or "2 stops". */
function stopsLabel(stops: number): string {
  if (stops === 0) return 'Direct';
  return `${stops} stop${stops > 1 ? 's' : ''}`;
}

/** FR 2: how many seats are left for the party in this cabin. */
function seatsLabel(availableSeats: number): string {
  return availableSeats === 1 ? '1 seat available' : `${availableSeats} seats available`;
}

/** A connection books both real flight IDs; a direct flight books its own. */
function bookingHrefOf(result: SearchResult, party: string): string {
  const [firstLeg, secondLeg] = result.legs;
  return secondLeg
    ? `/book?flightId=${firstLeg.flightId}&connectionFlightId=${secondLeg.flightId}&${party}`
    : `/book?flightId=${result.flightId}&${party}`;
}

/** The delay line, or nothing when the flight is on schedule. */
function DelayNote({ estimated, scheduled }: { estimated?: string; scheduled: string }) {
  if (!estimated) return null;
  return (
    <span className="font-bold text-navy">
      {' '}
      · Delayed: now departs <time dateTime={estimated}>{timeOf(estimated)}</time> (scheduled{' '}
      {timeOf(scheduled)})
    </span>
  );
}

/** US-FS-08: each leg, with the layover before it. */
function ConnectionLegs({ legs }: { legs: SearchResult['legs'] }) {
  return (
    <ol
      className="col-span-3 flex flex-col gap-1 border-t border-line pt-2"
      aria-label="Connection"
    >
      {legs.map((leg, index) => (
        <li
          key={leg.flightId}
          className="flex flex-wrap items-center gap-x-2 text-xs text-navy-soft"
        >
          {index > 0 && (
            <span className="font-bold text-navy">
              Layover in {leg.origin.code} for{' '}
              {formatDuration(layoverMinutes(legs[index - 1].arrivalUtc, leg.departureUtc))}
              {' · '}
            </span>
          )}
          <span className="font-bold text-navy">{leg.flightNumber}</span>
          <span>
            {leg.origin.code} {timeOf(leg.departureLocal)} → {leg.destination.code}{' '}
            {timeOf(leg.arrivalLocal)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function ResultCard({ result, party, selection }: ResultCardProps) {
  const chosen = selection?.selectedId === result.flightId;
  const stops = stopsLabel(result.stops);
  const firstLeg = result.legs[0];
  // A connection's `flightId` is "first~second", so links use the real flight IDs from the legs.
  const detailsHref = `/flights/${firstLeg.flightId}?${party}`;
  const bookingHref = bookingHrefOf(result, party);
  return (
    <article
      aria-label={`${result.flightNumber}, ${result.airline.name}`}
      className={`grid gap-5 rounded-card border bg-white p-5 sm:grid-cols-[160px_minmax(0,1fr)] xl:grid-cols-[160px_minmax(0,1fr)_auto] xl:items-center ${chosen ? 'border-navy shadow-[inset_0_0_0_2px_var(--color-navy)]' : 'border-line'}`}
      data-testid="search-result"
    >
      <div className="flex flex-col justify-center gap-1 rounded-inset bg-navy px-[19px] py-3 text-white sm:min-h-[86px]">
        <p className="text-lg leading-tight font-extrabold">{result.airline.name}</p>
        <p className="text-[11px] font-bold text-teal uppercase">
          {result.flightNumber} · {CABIN_LABEL[result.cabin]}
        </p>
      </div>

      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
        <p className="flex flex-col">
          <time
            dateTime={result.departureLocal}
            className="text-[28px] leading-none font-extrabold"
          >
            {timeOf(result.departureLocal)}
          </time>
          <span className="mt-2 pl-1 text-[13px] font-bold text-navy-soft">
            {result.origin.code}
          </span>
        </p>
        <p className="flex flex-col items-center text-center">
          <span aria-hidden="true" className="text-[30px] leading-none font-bold text-navy-soft">
            →
          </span>
          <span className="sr-only">to</span>
          <span className="mt-1 text-xs font-medium text-navy-soft">
            {stops} · {formatDuration(result.durationMinutes)}
          </span>
        </p>
        <p className="flex flex-col items-end sm:items-start">
          <time dateTime={result.arrivalLocal} className="text-[28px] leading-none font-extrabold">
            {timeOf(result.arrivalLocal)}
          </time>
          <span className="mt-2 pl-1 text-[13px] font-bold text-navy-soft">
            {result.destination.code}
          </span>
        </p>
        <p className="col-span-3 text-xs font-medium text-navy-soft">
          {dayOf(result.departureLocal)}
          <DelayNote estimated={result.estimatedDepartureLocal} scheduled={result.departureLocal} />
          {' · '}
          {/* FR 2: the seats left for the party, so a flight that cannot take everyone is obvious. */}
          <span className="font-bold text-navy" data-testid="result-seats">
            {seatsLabel(result.availableSeats)}
          </span>
        </p>
        {result.stops > 0 && <ConnectionLegs legs={result.legs} />}
      </div>

      <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between xl:col-span-1 xl:flex-col xl:items-end">
        <div className="xl:text-right">
          <p className="text-[28px] leading-none font-extrabold" data-testid="result-total">
            {formatMoney(result.total)}
          </p>
          <p className="mt-1 text-xs text-navy-soft">
            Total · {formatMoney(result.adultFare)} per adult
          </p>
          <ul className="text-xs text-navy-soft" aria-label="Price breakdown">
            {result.breakdown.map((line) => (
              <li key={line.passengerType}>
                {describeLine(line)} = {formatMoney(line.amount)}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={detailsHref}
            aria-label={`View flight ${result.flightNumber}`}
            className={`${ACTION} border border-line bg-white hover:border-navy`}
          >
            Details
          </Link>
          {selection ? (
            <button
              type="button"
              aria-pressed={chosen}
              aria-label={`Select ${result.flightNumber}`}
              onClick={() => selection.onSelect(result.flightId)}
              className={`${ACTION} ${chosen ? 'bg-teal text-navy shadow-[inset_0_0_0_2px_var(--color-navy)]' : 'bg-navy text-white hover:bg-navy-soft'}`}
            >
              {chosen ? 'Selected ✓' : 'Select flight'}
            </button>
          ) : (
            <Link
              href={bookingHref}
              aria-label={`Book ${result.flightNumber}`}
              className={`${ACTION} bg-navy text-white hover:bg-navy-soft`}
            >
              Select flight <span aria-hidden="true">↗</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

/** Minutes between two ISO instants, for the layover shown between connection legs. */
function layoverMinutes(arrivalUtc: string, departureUtc: string): number {
  return Math.max(0, Math.round((Date.parse(departureUtc) - Date.parse(arrivalUtc)) / 60_000));
}

interface FlexibleResultsProps {
  page: FlexibleDatePage;
  onChange: (updates: Record<string, string | null>) => void;
  onClearFilters: () => void;
  /** adults, children, infants and cabin as a query string, carried to the flight and booking pages. */
  party: string;
}

/**
 * US-FS-07: one row per day, each showing the best flight under the chosen sort. A day with no
 * flights says so; the traveler compares dates before opening one.
 */
export function FlexibleResultsSection(props: FlexibleResultsProps) {
  const { page, onChange, onClearFilters, party } = props;
  const withFlights = page.days.filter((day) => day.best).length;
  const filtered = Object.keys(page.filters).length > 0;

  return (
    <section aria-labelledby="flexible-heading" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="flexible-heading" className="text-2xl font-extrabold">
            Best fares by date
          </h2>
          <p role="status" className="text-[13px] font-semibold text-navy-soft">
            {withFlights === page.days.length
              ? `${withFlights} ${withFlights === 1 ? 'day' : 'days'} with flights`
              : `${withFlights} of ${page.days.length} days with flights`}
          </p>
        </div>
        <div className="flex flex-col gap-1 sm:w-56">
          <label htmlFor="flexible-sort" className="text-sm font-medium">
            Sort by
          </label>
          <select
            id="flexible-sort"
            value={page.sort}
            onChange={(event) => onChange({ sort: event.target.value })}
            className={INPUT_CLASS}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {withFlights === 0 && <EmptyState filtered={filtered} onClearFilters={onClearFilters} />}

      <ol className="flex flex-col gap-5" aria-label="Best flights by date">
        {page.days.map((day) => (
          <li key={day.date} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg font-extrabold">{dayOf(day.date)}</h3>
              <p className="text-xs font-semibold text-navy-soft">
                {day.total === 1 ? '1 flight' : `${day.total} flights`}
              </p>
            </div>
            {day.best ? (
              <ResultCard result={day.best} party={party} />
            ) : (
              <p className="rounded-[18px] border border-dashed border-line bg-ice p-4 text-sm text-navy-soft">
                No flights on this day.
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
