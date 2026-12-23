'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { AirportInput } from '@/app/search/airport-input';
import { RAIL, RAIL_BUTTON, RAIL_CONTROL, RailCell } from '@/app/search/field';
import { FormAlert } from '@/components/auth-card';
import { PAGE, StatusPill } from '@/components/page-parts';
import { Sky } from '@/components/sky';
import { BUTTON_QUIET, CARD, HEADING, LABEL, SIZE_MD } from '@/components/ui';
import { errorMessage, formText } from '@/lib/api';
import { type Flight, type FlightStatus, listRouteFlights, STATUS_LABEL } from '@/lib/flights-api';
import { dayOf, timeOf } from '@/lib/format';
import { cn } from '@/lib/utils';

const today = () => new Date().toLocaleDateString('en-CA');
const MISSING = {
  origin: 'Type a city or an airport code.',
  destination: 'Type a city or an airport code.',
  date: 'Choose a day.',
};

/**
 * Flight status (US-FL-02): every flight on a route on one day, including those that have left or
 * were cancelled. The search only shows what can still be booked. The URL holds the question.
 */
export function StatusView() {
  const params = useSearchParams();
  const origin = params.get('origin') ?? '';
  const destination = params.get('destination') ?? '';
  const date = params.get('date') ?? '';

  const asked = Boolean(origin && destination && date);

  const flights = useQuery({
    queryKey: ['route-flights', origin, destination, date],
    queryFn: () => listRouteFlights(origin, destination, date),
    enabled: asked,
    // A status is only worth something while it is fresh.
    refetchInterval: 60_000,
    retry: false,
  });

  return (
    <>
      <Sky
        narrow
        title="Flight status"
        hint="Every flight on a route, on the day you choose."
        className="pb-32 md:pb-40"
      >
        <StatusForm key={params.toString()} origin={origin} destination={destination} date={date} />
      </Sky>
      <div className={PAGE}>
        {!asked && <Meanings />}
        {flights.isLoading && (
          <p role="status" className="text-lg font-medium text-ink-soft">
            Looking up the flights…
          </p>
        )}
        <FormAlert message={flights.isError ? errorMessage(flights.error) : null} />
        {flights.data && <Board flights={flights.data} date={date} />}
      </div>
    </>
  );
}

interface Question {
  origin: string;
  destination: string;
  date: string;
}

/** Which route and which day; the answer goes into the URL. */
function StatusForm({ origin, destination, date }: Question) {
  const router = useRouter();
  const [errors, setErrors] = useState<Partial<Question>>({});

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => formText(data, name).trim().toUpperCase();
    const empty = Object.entries(MISSING).filter(([name]) => !text(name));
    setErrors(Object.fromEntries(empty));
    if (empty.length) return;
    const next = new URLSearchParams({
      origin: text('origin'),
      destination: text('destination'),
      date: text('date'),
    });
    router.push(`/status?${next.toString()}`, { scroll: false });
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Flight status" className={cn(RAIL, 'mt-8')}>
      <div className="flex flex-col lg:flex-1 lg:flex-row">
        <RailCell id="status-origin" label="From" error={errors.origin}>
          {(control) => (
            <AirportInput
              {...control}
              name="origin"
              defaultValue={origin}
              className={`${RAIL_CONTROL} uppercase placeholder:normal-case`}
            />
          )}
        </RailCell>
        <RailCell id="status-destination" label="To" error={errors.destination}>
          {(control) => (
            <AirportInput
              {...control}
              name="destination"
              defaultValue={destination}
              className={`${RAIL_CONTROL} uppercase placeholder:normal-case`}
            />
          )}
        </RailCell>
        <RailCell id="status-date" label="Day" error={errors.date}>
          {(control) => (
            <input
              {...control}
              name="date"
              type="date"
              defaultValue={date || today()}
              suppressHydrationWarning
              className={RAIL_CONTROL}
            />
          )}
        </RailCell>
      </div>
      <button type="submit" className={RAIL_BUTTON}>
        Show flights
      </button>
    </form>
  );
}

const MEANINGS: Record<FlightStatus, string> = {
  SCHEDULED: 'It leaves at the time you booked.',
  DELAYED: 'It leaves later. The new time is shown.',
  BOARDING: 'Go to the gate now.',
  DEPARTED: 'It is in the air.',
  ARRIVED: 'It has landed.',
  CANCELLED: 'It will not fly. Your trip shows what happens next.',
};

/** Before a route is chosen: the six words this page answers with. */
function Meanings() {
  return (
    <section aria-labelledby="meanings" className="flex flex-col gap-5">
      <h2 id="meanings" className={HEADING}>
        What the words mean
      </h2>
      <dl className="grid gap-x-10 sm:grid-cols-2">
        {(Object.keys(MEANINGS) as FlightStatus[]).map((status) => (
          <div
            key={status}
            className="flex items-center gap-4 border-t border-line py-4 text-base sm:gap-5"
          >
            <dt className="w-24 shrink-0">
              <StatusPill label={STATUS_LABEL[status]} />
            </dt>
            <dd>{MEANINGS[status]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Board({ flights, date }: { flights: Flight[]; date: string }) {
  if (flights.length === 0) {
    return (
      <div className={`${CARD} flex flex-col gap-2`}>
        <p className="font-story text-2xl font-semibold">No flights on this route that day.</p>
        <p className="text-base text-ink-soft">Try another day, or turn the route around.</p>
      </div>
    );
  }
  const [{ origin, destination }] = flights;
  return (
    <section aria-labelledby="board-title" className="flex flex-col gap-5">
      <div>
        <h2 id="board-title" className={HEADING}>
          {origin.city} to {destination.city}
        </h2>
        <p className="mt-1 text-base text-ink-soft">
          {dayOf(date)} · {flights.length} {flights.length === 1 ? 'flight' : 'flights'} · times are
          local to each airport
        </p>
      </div>
      <ul aria-label="Flights" className={`${CARD} divide-y divide-line py-1 sm:py-2`}>
        {flights.map((flight) => (
          <Row key={flight.id} flight={flight} />
        ))}
      </ul>
    </section>
  );
}

function Row({ flight }: { flight: Flight }) {
  const { estimatedDepartureLocal: moved, scheduledDepartureLocal: planned } = flight;
  const cancelled = flight.status === 'CANCELLED';
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-3 py-5 sm:grid-cols-[150px_1fr_auto_auto]">
      <div>
        <time
          dateTime={moved ?? planned}
          className={cn(
            'font-story text-[30px] leading-none font-semibold',
            cancelled && 'text-ink-soft line-through',
          )}
        >
          {timeOf(moved ?? planned)}
        </time>
        {moved && <p className={`mt-1 ${LABEL}`}>Scheduled {timeOf(planned)}</p>}
      </div>
      <div className="max-sm:order-3">
        <p className="text-lg leading-tight font-semibold">{flight.airline.name}</p>
        <p className={LABEL}>
          {flight.flightNumber} · arrives {timeOf(flight.scheduledArrivalLocal)}
        </p>
      </div>
      <StatusPill label={STATUS_LABEL[flight.status]} />
      <Link
        href={`/flights/${flight.id}`}
        aria-label={`Open flight ${flight.flightNumber}`}
        className={`${BUTTON_QUIET} ${SIZE_MD} max-sm:order-4`}
      >
        Open
      </Link>
    </li>
  );
}
