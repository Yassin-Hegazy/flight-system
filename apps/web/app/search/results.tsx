'use client';

import { Plane } from 'lucide-react';
import Link from 'next/link';
import { dayOf, describeLine, formatDuration, formatMoney, timeOf } from '@/lib/format';
import {
  type FlexibleDatePage,
  type ResultPage,
  type SearchResult,
  SORT_OPTIONS,
} from '@/lib/search-api';
import {
  BUTTON_PRIMARY,
  BUTTON_QUIET,
  BUTTON_SECONDARY,
  CARD,
  HEADING,
  LABEL,
  SIZE_MD,
} from '@/components/ui';
import { cn } from '@/lib/utils';
import { INPUT_CLASS } from './field';

const BUTTON_CLASS = `${BUTTON_QUIET} ${SIZE_MD}`;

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
  /** One way only: asks for the same route on the days around it. */
  onFlexible?: () => void;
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
          <h2 id={headingId} className={HEADING}>
            {title}
          </h2>
          <p role="status" className="mt-1 text-[15px] font-medium text-ink-soft">
            {page.total === 1 ? '1 flight' : `${page.total} flights`}
          </p>
        </div>
        <div className="flex flex-col gap-1 sm:w-56">
          <label htmlFor={`${id}-sort`} className={LABEL}>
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
        <EmptyState
          filtered={filtered}
          onClearFilters={onClearFilters}
          onFlexible={props.onFlexible}
        />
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
  onFlexible,
}: {
  filtered: boolean;
  onClearFilters: () => void;
  onFlexible?: () => void;
}) {
  if (!filtered) {
    return (
      <div className={`${CARD} flex flex-col items-center gap-2 text-center`}>
        <p className="font-story text-2xl font-semibold">No flights on this day</p>
        <p className="text-base text-ink-soft">Try another date or route.</p>
        {onFlexible && (
          <button type="button" className={`${BUTTON_CLASS} mt-3`} onClick={onFlexible}>
            Look at the days around it
          </button>
        )}
      </div>
    );
  }
  return (
    <div className={`${CARD} flex flex-col items-center gap-4 text-center`}>
      <p className="font-story text-2xl font-semibold">No flights match these filters</p>
      <button type="button" className={BUTTON_CLASS} onClick={onClearFilters}>
        Clear filters
      </button>
    </div>
  );
}

const CABIN_LABEL = { ECONOMY: 'Economy', BUSINESS: 'Business' } as const;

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
    <span className="font-bold text-danger">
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
          className="flex flex-wrap items-center gap-x-2 text-sm text-ink-soft"
        >
          {index > 0 && (
            <span className="font-bold text-ink">
              Layover in {leg.origin.code} for{' '}
              {formatDuration(layoverMinutes(legs[index - 1].arrivalUtc, leg.departureUtc))}
              {' · '}
            </span>
          )}
          <span className="font-bold text-ink">{leg.flightNumber}</span>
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
      className={cn(
        CARD,
        'grid gap-6 sm:p-6 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center xl:gap-10',
        chosen && 'border-scarf shadow-[inset_0_0_0_2px_var(--color-scarf)]',
      )}
      data-testid="search-result"
    >
      <div className="flex min-w-0 flex-col gap-5">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-story text-xl leading-tight font-semibold">
            {result.airline.name}
          </span>
          <span className={LABEL}>
            {result.flightNumber} · {CABIN_LABEL[result.cabin]}
          </span>
        </p>
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
          <p className="flex flex-col">
            <time
              dateTime={result.departureLocal}
              className="font-story text-[34px] leading-none font-semibold"
            >
              {timeOf(result.departureLocal)}
            </time>
            <span className="mt-2 text-[15px] font-semibold text-ink-soft">
              {result.origin.code}
            </span>
          </p>
          <p className="flex flex-col items-center text-center">
            <span aria-hidden="true" className="flex w-full max-w-[280px] items-center">
              <span className="size-2 shrink-0 rounded-full bg-ink" />
              <span className="h-0 flex-1 border-t-2 border-dashed border-input" />
              <Plane className="mx-1 size-5 rotate-45 text-scarf" />
              <span className="h-0 flex-1 border-t-2 border-dashed border-input" />
              <span className="size-2 shrink-0 rounded-full bg-ink" />
            </span>
            <span className="sr-only">to</span>
            <span className="mt-1 text-sm font-medium text-ink-soft">
              {stops} · {formatDuration(result.durationMinutes)}
            </span>
          </p>
          <p className="flex flex-col items-end sm:items-start">
            <time
              dateTime={result.arrivalLocal}
              className="font-story text-[34px] leading-none font-semibold"
            >
              {timeOf(result.arrivalLocal)}
            </time>
            <span className="mt-2 text-[15px] font-semibold text-ink-soft">
              {result.destination.code}
            </span>
          </p>
          <p className="col-span-3 text-sm font-medium text-ink-soft">
            {dayOf(result.departureLocal)}
            <DelayNote
              estimated={result.estimatedDepartureLocal}
              scheduled={result.departureLocal}
            />
            {' · '}
            {/* FR 2: the seats left for the party, so a flight that cannot take everyone is obvious. */}
            <span className="font-bold text-ink" data-testid="result-seats">
              {seatsLabel(result.availableSeats)}
            </span>
          </p>
          {result.stops > 0 && <ConnectionLegs legs={result.legs} />}
        </div>
      </div>

      <div className="flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between xl:flex-col xl:items-end xl:border-t-0 xl:pt-0">
        <div className="xl:text-right">
          <p
            className="font-story text-[34px] leading-none font-semibold"
            data-testid="result-total"
          >
            {formatMoney(result.total)}
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            Total · {formatMoney(result.adultFare)} per adult
          </p>
          <ul className="text-[13px] text-ink-soft" aria-label="Price breakdown">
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
            className={`${BUTTON_QUIET} ${SIZE_MD}`}
          >
            Details
          </Link>
          {selection ? (
            <button
              type="button"
              aria-pressed={chosen}
              aria-label={`Select ${result.flightNumber}`}
              onClick={() => selection.onSelect(result.flightId)}
              className={`${chosen ? BUTTON_PRIMARY : BUTTON_SECONDARY} ${SIZE_MD}`}
            >
              {chosen ? 'Selected ✓' : 'Select flight'}
            </button>
          ) : (
            <Link
              href={bookingHref}
              aria-label={`Book ${result.flightNumber}`}
              className={`${BUTTON_SECONDARY} ${SIZE_MD}`}
            >
              Select flight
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
          <h2 id="flexible-heading" className={HEADING}>
            Best fares by date
          </h2>
          <p role="status" className="mt-1 text-[15px] font-medium text-ink-soft">
            {withFlights === page.days.length
              ? `${withFlights} ${withFlights === 1 ? 'day' : 'days'} with flights`
              : `${withFlights} of ${page.days.length} days with flights`}
          </p>
        </div>
        <div className="flex flex-col gap-1 sm:w-56">
          <label htmlFor="flexible-sort" className={LABEL}>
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
              <h3 className="font-story text-xl font-semibold">{dayOf(day.date)}</h3>
              <p className="text-sm font-medium text-ink-soft">
                {day.total === 1 ? '1 flight' : `${day.total} flights`}
              </p>
            </div>
            {day.best ? (
              <ResultCard result={day.best} party={party} />
            ) : (
              <p className="rounded-card bg-cream p-5 text-[15px] text-ink-soft">
                No flights on this day.
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
