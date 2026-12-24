'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { errorMessage } from '@/lib/api';
import { type Flight, getFlight, STATUS_LABEL } from '@/lib/flights-api';
import { dayOf, formatDuration, formatMoney, timeOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import { FormAlert } from '@/components/auth-card';
import { INK_LINK, MAIN_LINK, PAGE_WIDE, Route, Stamp } from '@/components/page-parts';
import { PlacePicture, placeOf } from '@/components/place-picture';
import { Sky } from '@/components/sky';
import { CARD_DARK, FIGURE, LABEL, LABEL_ON_DARK } from '@/components/ui';

const CABINS = [
  ['ECONOMY', 'Economy'],
  ['BUSINESS', 'Business'],
] as const;

/** Flight details (US-FL-01) and current status (US-FL-02), drawn as a boarding pass. */
export function FlightView() {
  const { id } = useParams<{ id: string }>();
  const flight = useQuery({ queryKey: ['flight', id], queryFn: () => getFlight(id), retry: false });

  if (flight.isPending) {
    return (
      <Sky hour="late" title="Your flight" hint={<span role="status">Loading the flight…</span>} />
    );
  }
  if (flight.isError) {
    return (
      <>
        <Sky hour="late" title="Your flight" />
        <div className={PAGE_WIDE}>
          <FormAlert message={errorMessage(flight.error)} />
          <div>
            <Link href="/search" className={INK_LINK}>
              Back to search
            </Link>
          </div>
        </div>
      </>
    );
  }
  return <Ticket flight={flight.data} />;
}

const BOOKABLE = new Set(['SCHEDULED', 'DELAYED']);

function Ticket({ flight }: { flight: Flight }) {
  // The party and cabin chosen in the search, if the traveler came from there.
  const party = useSearchParams().toString();
  const delayed = flight.estimatedDepartureLocal !== undefined;
  const cancelled = flight.status === 'CANCELLED';
  const departure = flight.estimatedDepartureLocal ?? flight.scheduledDepartureLocal;

  return (
    <>
      <Sky
        hour="late"
        title={`${flight.origin.city} to ${flight.destination.city}`}
        hint={`${flight.airline.name} ${flight.flightNumber} · ${dayOf(departure)}`}
      />
      <div className={PAGE_WIDE}>
        <div
          className={cn(
            'grid items-start gap-8',
            placeOf(flight.destination.code) && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]',
          )}
        >
          <section aria-label={`Flight ${flight.flightNumber}`} className={`${CARD_DARK} sm:p-7`}>
            <div className="drawn-box text-ink">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-6 pb-4 sm:px-7">
                <p className={`${FIGURE} text-[34px]`}>{flight.airline.name}</p>
                {/* The status is always spelled out; colour only reinforces it. */}
                <p>
                  <span className="sr-only">Status: </span>
                  <Stamp
                    label={STATUS_LABEL[flight.status]}
                    testId="flight-status"
                    className="text-lg"
                  />
                </p>
              </div>

              <div className="line-top mx-5 grid grid-cols-[auto_1fr_auto] items-center gap-3 pt-7 sm:mx-7 sm:gap-6">
                <Place
                  code={flight.origin.code}
                  city={flight.origin.city}
                  name={flight.origin.name}
                />
                <Route className="justify-self-center" />
                <Place
                  code={flight.destination.code}
                  city={flight.destination.city}
                  name={flight.destination.name}
                  end
                />
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-5 px-5 py-7 sm:grid-cols-5 sm:px-7">
                <Detail label="Flight">{flight.flightNumber}</Detail>
                <Detail label="Date">{dayOf(departure)}</Detail>
                <Detail label="Departs">
                  <time dateTime={departure} data-testid="departs">
                    {timeOf(departure)}
                  </time>
                  {delayed && (
                    <span
                      data-testid="departs-scheduled"
                      className="block text-base font-normal text-ink-soft"
                    >
                      Scheduled {timeOf(flight.scheduledDepartureLocal)}
                    </span>
                  )}
                </Detail>
                <Detail label={delayed ? 'Arrives (scheduled)' : 'Arrives'}>
                  <time dateTime={flight.scheduledArrivalLocal} data-testid="arrives">
                    {timeOf(flight.scheduledArrivalLocal)}
                  </time>
                </Detail>
                <Detail label="Duration">{formatDuration(flight.durationMinutes)}</Detail>
              </dl>
            </div>

            <dl className="grid gap-x-10 gap-y-4 px-2 pt-6 sm:grid-cols-2 sm:px-5">
              {CABINS.map(([cabin, label]) => {
                const fare = flight.fares[cabin];
                return (
                  <div key={cabin} className="flex items-baseline justify-between gap-4">
                    <dt className={LABEL_ON_DARK}>{label}, per adult</dt>
                    <dd
                      data-testid={`fare-${cabin}`}
                      className={cn(
                        FIGURE,
                        'whitespace-nowrap',
                        fare ? 'text-[36px]' : 'text-2xl text-haze',
                      )}
                    >
                      {fare ? formatMoney(fare) : 'Not offered'}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p className="px-2 pt-5 text-base text-haze sm:px-5">
              Times are local to each airport.
              {delayed && ' The arrival time may change with the delay.'}
            </p>
          </section>
          <PlacePicture code={flight.destination.code} sizes="(min-width: 1024px) 420px, 100vw" />
        </div>

        {cancelled && (
          <p className="wash-blush p-5 text-xl font-bold text-danger">
            This flight was cancelled and cannot be booked.
          </p>
        )}

        <div className="flex flex-wrap gap-x-5 gap-y-4">
          {BOOKABLE.has(flight.status) && (
            <Link
              href={`/book?flightId=${flight.id}${party ? `&${party}` : ''}`}
              className={MAIN_LINK}
            >
              Continue to booking
            </Link>
          )}
          <Link
            href={`/search?origin=${flight.origin.code}&destination=${flight.destination.code}&date=${flight.scheduledDepartureLocal.slice(0, 10)}`}
            className={INK_LINK}
          >
            Back to results
          </Link>
        </div>
      </div>
    </>
  );
}

function Place({
  code,
  city,
  name,
  end,
}: {
  code: string;
  city: string;
  name: string;
  end?: boolean;
}) {
  return (
    <div className={cn('min-w-0', end && 'text-right')}>
      <p className={`${FIGURE} text-[clamp(2.75rem,9vw,80px)]`}>{code}</p>
      <p className="mt-1 text-lg leading-tight font-bold">{city}</p>
      <p className="mt-1 hidden text-base text-ink-soft sm:block">{name}</p>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className={LABEL}>{label}</dt>
      <dd className="mt-1 text-xl leading-tight font-bold">{children}</dd>
    </div>
  );
}
