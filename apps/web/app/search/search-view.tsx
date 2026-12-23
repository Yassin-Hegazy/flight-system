'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { MAIN_LINK, PAGE_WIDE } from '@/components/page-parts';
import { PlacePicture } from '@/components/place-picture';
import { Sky } from '@/components/sky';
import { CARD_DARK } from '@/components/ui';
import { dayOf } from '@/lib/format';
import {
  type ApiErrorBody,
  runSearch,
  type SearchOutcome,
  SearchRequestError,
  type SearchResult,
} from '@/lib/search-api';
import { FILTER_PARAMS, FiltersPanel, rejectsFilter } from './filters-panel';
import { FlexibleResultsSection, ResultsSection } from './results';
import { SearchForm } from './search-form';
import { StartPlaces } from './start-places';

const PAGE_PARAMS = ['page', 'outboundPage', 'inboundPage'];
/** Errors the form has a field for; any other one is shown above the form. */
const FORM_FIELDS = new Set([
  'origin',
  'destination',
  'date',
  'dateFrom',
  'dateTo',
  'returnDate',
  'adults',
  'children',
  'infants',
  'cabin',
  'maxTotal',
  'departFrom',
  'departTo',
  'airlines',
  'connections',
]);

type Update = (updates: Record<string, string | null>) => void;

/**
 * The search page's interactive part. The URL is the state: the form writes the criteria into it,
 * the sort and pager change one parameter, and every change is one request to the API.
 */
export function SearchView() {
  const params = useSearchParams();
  const router = useRouter();
  const query = params.toString();

  const search = useQuery({
    queryKey: ['search', query],
    queryFn: () => runSearch(new URLSearchParams(query)),
    enabled: canSearch(params),
    retry: false,
  });

  const navigate = (next: URLSearchParams) =>
    router.push(`/search?${next.toString()}`, { scroll: false });
  const update: Update = (updates) => {
    const next = new URLSearchParams(query);
    for (const [name, value] of Object.entries(updates)) {
      if (value === null) next.delete(name);
      else next.set(name, value);
    }
    navigate(next);
  };

  const requestError = search.error instanceof SearchRequestError ? search.error.body : null;
  const errors = requestError?.fieldErrors ?? {};
  const found = search.data ? resultsOf(search.data) : [];
  const airlines = airlinesOf(useQueryClient());

  return (
    <>
      <Sky {...headingOf(params, found)} className="pb-32 md:pb-40">
        <div className="mt-8 flex flex-col gap-4">
          <ErrorBanner failed={search.isError} requestError={requestError} />
          <SearchForm
            key={query}
            params={new URLSearchParams(query)}
            errors={errors}
            pending={search.isFetching}
            onSearch={navigate}
          />
        </div>
      </Sky>
      <div className={PAGE_WIDE}>
        {!canSearch(params) && <StartPlaces />}
        <PendingNote pending={search.isFetching} hasData={Boolean(search.data)} />
        {search.data || rejectsFilter(errors) ? (
          <div className="grid items-start gap-8 lg:grid-cols-[272px_minmax(0,1fr)]">
            <div className="flex flex-col gap-6">
              <PlacePicture code={params.get('destination')} className="hidden lg:block" />
              <FiltersPanel
                key={`filters-${query}`}
                params={params}
                errors={errors}
                airlines={airlines}
                highestTotal={Math.max(0, ...found.map((result) => result.total.amountMinor))}
                onChange={update}
              />
            </div>
            {search.data && (
              <Results
                key={`results-${query}`}
                outcome={search.data}
                update={update}
                party={partyOf(params)}
              />
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}

/** The form has enough to ask the API: a route and a date (or a flexible range). */
function canSearch(params: URLSearchParams): boolean {
  // Opened with flexible dates on, but no days chosen yet.
  if (params.get('dates') === 'flexible') return false;
  return (
    Boolean(params.get('origin') && params.get('destination')) &&
    Boolean(params.get('date') || params.get('dateFrom'))
  );
}

/** Every airline in any cached answer, so a ticked one stays offered when it filters to nothing. */
function airlinesOf(client: ReturnType<typeof useQueryClient>): Record<string, string> {
  return Object.fromEntries(
    client
      .getQueriesData<SearchOutcome>({ queryKey: ['search'] })
      .flatMap(([, outcome]) => (outcome ? resultsOf(outcome) : []))
      .map((result) => [result.airline.code, result.airline.name]),
  );
}

/** "Searching…" while the first answer for this query is on its way. */
function PendingNote({ pending, hasData }: { pending: boolean; hasData: boolean }) {
  if (!pending || hasData) return null;
  return (
    <p role="status" className="text-lg font-medium text-ink-soft">
      Searching…
    </p>
  );
}

function resultsOf(outcome: SearchOutcome): SearchResult[] {
  switch (outcome.kind) {
    case 'one-way':
      return outcome.page.items;
    case 'round-trip':
      return [...outcome.outbound.items, ...outcome.inbound.items];
    case 'flexible':
      return outcome.page.days.flatMap((day) => (day.best ? [day.best] : []));
  }
}

/** The route's city names from the results, or its codes while there are none. */
function cities(results: SearchResult[], origin: string, destination: string): [string, string] {
  const leg = results.find((result) => result.origin.code === origin);
  return leg ? [leg.origin.city, leg.destination.city] : [origin, destination];
}

/** Adults, children and infants together, with the API's defaults. */
function partySize(params: URLSearchParams): number {
  return ['adults', 'children', 'infants'].reduce(
    (sum, name) => sum + (Number(params.get(name) ?? (name === 'adults' ? '1' : '0')) || 0),
    0,
  );
}

/** The dates line for the heading, or null when the form is still empty. */
function headingDates(params: URLSearchParams): string | null {
  const dateFrom = params.get('dateFrom');
  const date = params.get('date');
  if (dateFrom) {
    const dateTo = params.get('dateTo');
    return dateTo && dateTo !== dateFrom
      ? `${dayOf(dateFrom)} – ${dayOf(dateTo)}`
      : dayOf(dateFrom);
  }
  const returnDate = params.get('returnDate');
  if (!date) return null;
  return returnDate ? `${dayOf(date)} – ${dayOf(returnDate)}` : dayOf(date);
}

/** "Flexible dates", "Round trip" or "One way", from the URL. */
function tripKind(params: URLSearchParams): string {
  if (params.get('dateFrom')) return 'Flexible dates';
  return params.get('returnDate') ? 'Round trip' : 'One way';
}

/** "Cairo → London" once a route is searched, with the dates and the party under it. */
function headingOf(params: URLSearchParams, results: SearchResult[]) {
  const origin = params.get('origin');
  const destination = params.get('destination');
  const dates = canSearch(params) ? headingDates(params) : null;
  if (!origin || !destination || !dates) {
    return { title: 'Search flights', hint: 'Tell us where from, where to and when.' };
  }
  const [from, to] = cities(results, origin, destination);
  const people = partySize(params);
  return {
    title: `${from} → ${to}`,
    hint: `${dates} · ${people} ${people === 1 ? 'passenger' : 'passengers'} · ${tripKind(params)}`,
  };
}

const ALERT_CLASS =
  'rounded-field border border-danger bg-sheet p-3 text-sm font-semibold text-danger';

/** Errors that belong to no form field (an unknown airport, a bad sort), or an outage. */
function ErrorBanner({
  failed,
  requestError,
}: {
  failed: boolean;
  requestError: ApiErrorBody | null;
}) {
  if (!failed) return null;
  if (!requestError) {
    return (
      <p role="alert" className={ALERT_CLASS}>
        Search is unavailable right now. Please try again.
      </p>
    );
  }
  const placed = Object.keys(requestError.fieldErrors ?? {}).some((name) => FORM_FIELDS.has(name));
  if (placed) return null;
  return (
    <p role="alert" className={ALERT_CLASS}>
      {requestError.message}
    </p>
  );
}

/** The party and cabin of this search, with the API's defaults filled in. */
function partyOf(params: URLSearchParams): string {
  return new URLSearchParams({
    adults: params.get('adults') ?? '1',
    children: params.get('children') ?? '0',
    infants: params.get('infants') ?? '0',
    cabin: params.get('cabin') ?? 'ECONOMY',
  }).toString();
}

interface ResultsProps {
  outcome: SearchOutcome;
  update: Update;
  party: string;
}

function Results({ outcome, update, party }: ResultsProps) {
  // A round trip is booked as a pair: one flight chosen from each list.
  const [picked, setPicked] = useState<{ outbound: string | null; inbound: string | null }>({
    outbound: null,
    inbound: null,
  });
  const clearFilters = () =>
    update(Object.fromEntries([...FILTER_PARAMS, ...PAGE_PARAMS].map((name) => [name, null])));

  if (outcome.kind === 'one-way') {
    return (
      <ResultsSection
        id="flights"
        title="Flights"
        page={outcome.page}
        sortParam="sort"
        pageParam="page"
        onChange={update}
        onClearFilters={clearFilters}
        party={party}
        onFlexible={() => update({ dates: 'flexible' })}
      />
    );
  }
  if (outcome.kind === 'flexible') {
    return (
      <FlexibleResultsSection
        page={outcome.page}
        onChange={update}
        onClearFilters={clearFilters}
        party={party}
      />
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <ResultsSection
        id="outbound"
        title="Outbound"
        page={outcome.outbound}
        sortParam="outboundSort"
        pageParam="outboundPage"
        onChange={update}
        onClearFilters={clearFilters}
        party={party}
        selection={{
          selectedId: picked.outbound,
          onSelect: (outbound) => setPicked((current) => ({ ...current, outbound })),
        }}
      />
      <ResultsSection
        id="inbound"
        title="Return"
        page={outcome.inbound}
        sortParam="inboundSort"
        pageParam="inboundPage"
        onChange={update}
        onClearFilters={clearFilters}
        party={party}
        selection={{
          selectedId: picked.inbound,
          onSelect: (inbound) => setPicked((current) => ({ ...current, inbound })),
        }}
      />
      <div className={`${CARD_DARK} flex flex-wrap items-center gap-4`}>
        {picked.outbound && picked.inbound ? (
          <Link
            href={`/book?flightId=${picked.outbound}&returnFlightId=${picked.inbound}&${party}`}
            className={`${MAIN_LINK} focus-visible:outline-white`}
          >
            Continue to booking
          </Link>
        ) : (
          <p role="status" className="text-base font-semibold">
            Select an outbound and a return flight to book them together.
          </p>
        )}
      </div>
    </div>
  );
}
