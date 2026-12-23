'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { FormAlert } from '@/components/auth-card';
import { StatusPill } from '@/components/page-parts';
import {
  actionLabel,
  changeLines,
  type FlightFilter,
  getHealth,
  listAudit,
  listFlights,
  utcDay,
} from '@/lib/admin-api';
import { errorMessage } from '@/lib/api';
import { CARD_DARK, HEADING } from '@/components/ui';
import { STATUS_LABEL } from '@/lib/flights-api';
import { dayOf, formatInstant, timeOf } from '@/lib/format';
import {
  AdminTable,
  CardHeading,
  INK_BUTTON,
  MAIN_BUTTON,
  QUIET_BUTTON,
  Stat,
} from './admin-parts';

const UPCOMING = 6;
const RECENT = 5;

/** How many flights match, read from the total of a one-row page. */
function useCount(key: string, filter: FlightFilter) {
  return useQuery({
    queryKey: ['admin-count', key, filter],
    queryFn: () => listFlights(filter).then((page) => page.total),
  });
}

/** Today's numbers, what departs next and the latest changes (US-AD-05, US-AD-07). */
export function Dashboard() {
  // Read once, so the windows stay put while the page is open.
  const [now] = useState(() => new Date());
  const today = utcDay(now.toISOString().slice(0, 10));
  const departing = useCount('today', today);
  const delayed = useCount('delayed', { ...today, status: 'DELAYED' });
  const cancelled = useCount('cancelled', { ...today, status: 'CANCELLED' });
  const next = useQuery({
    queryKey: ['admin-next', now.toISOString()],
    queryFn: () => listFlights({ departingFrom: now.toISOString() }),
  });
  const recent = useQuery({
    queryKey: ['admin-audit', undefined, 1],
    queryFn: () => listAudit(undefined, 1),
  });
  const failure = [departing, delayed, cancelled, next, recent].find((query) => query.isError);

  return (
    <>
      <FormAlert message={failure ? errorMessage(failure.error) : null} />
      <section aria-label="Today (UTC)" className="grid gap-4 sm:grid-cols-3">
        <Stat label="Departing today (UTC)" value={departing.data ?? '…'} testId="stat-today" />
        <Stat label="Delayed today" value={delayed.data ?? '…'} testId="stat-delayed" />
        <Stat label="Cancelled today" value={cancelled.data ?? '…'} testId="stat-cancelled" />
      </section>

      <ServiceHealth />

      <div className="flex flex-wrap gap-3">
        <Link href="/admin/flights/new" className={MAIN_BUTTON}>
          Create a flight
        </Link>
        <Link href="/admin/airports" className={QUIET_BUTTON}>
          Add an airport
        </Link>
        <Link href="/admin/admins" className={QUIET_BUTTON}>
          Create an administrator
        </Link>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="next-title" className="flex min-w-0 flex-col gap-4">
          <CardHeading title="Next departures" id="next-title" />
          {next.data &&
            (next.data.items.length === 0 ? (
              <p className="rounded-card border border-line bg-sheet p-5 font-semibold">
                Nothing scheduled ahead.
              </p>
            ) : (
              <AdminTable
                name="Next departures"
                head={['Flight', 'Route', 'Departs (local)', 'Status', '']}
              >
                {next.data.items.slice(0, UPCOMING).map((flight) => (
                  <tr key={flight.id}>
                    <td className="text-base font-bold">{flight.flightNumber}</td>
                    <td className="font-bold">
                      {flight.origin.code} <span aria-hidden="true">→</span>
                      <span className="sr-only">to</span> {flight.destination.code}
                    </td>
                    <td className="whitespace-nowrap">
                      {dayOf(flight.scheduledDepartureLocal)} ·{' '}
                      {timeOf(flight.scheduledDepartureLocal)}
                    </td>
                    <td>
                      <StatusPill label={STATUS_LABEL[flight.status]} />
                    </td>
                    <td className="text-right">
                      <Link
                        href={`/admin/flights/${flight.id}`}
                        aria-label={`Manage ${flight.flightNumber}`}
                        className={INK_BUTTON}
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </AdminTable>
            ))}
          <Link href="/admin/flights" className="self-start text-sm font-bold underline">
            All flights
          </Link>
        </section>

        <section
          aria-labelledby="recent-title"
          className={`${CARD_DARK} flex flex-col gap-5 sm:p-6`}
        >
          <h2 id="recent-title" className={HEADING}>
            Recent changes
          </h2>
          {recent.data &&
            (recent.data.length === 0 ? (
              <p className="text-sm text-haze">No changes yet.</p>
            ) : (
              <ul aria-label="Recent changes" className="flex flex-col gap-4">
                {recent.data.slice(0, RECENT).map((entry) => (
                  <li key={entry.id} className="border-t border-white/25 pt-3">
                    <p className="text-base font-semibold">{actionLabel(entry.action)}</p>
                    <p className="mt-1 text-sm break-all">
                      {changeLines(entry)[0] ?? entry.target}
                    </p>
                    <p className="mt-1 text-[13px] text-haze">{formatInstant(entry.createdAt)}</p>
                  </li>
                ))}
              </ul>
            ))}
          <Link
            href="/admin/audit"
            className="self-start text-[15px] font-semibold underline underline-offset-4 focus-visible:outline-white"
          >
            The whole audit trail
          </Link>
        </section>
      </div>
    </>
  );
}

const HEALTH = {
  connected: 'The service and its database are answering.',
  disconnected: 'The service is up, but its database is not answering.',
};

/** One line on whether the API and its database answer (GET /health), asked again every minute. */
function ServiceHealth() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
    refetchInterval: 60_000,
    retry: false,
  });
  if (health.isPending) return null;
  const well = health.data?.database === 'connected';
  return (
    <p className="flex items-center gap-3 text-base font-medium">
      <span
        aria-hidden="true"
        className={`size-3 shrink-0 rounded-full ${well ? 'bg-[#3f7d4a]' : 'bg-danger'}`}
      />
      <span data-testid="service-health">
        {health.data ? HEALTH[health.data.database] : 'The service is not answering.'}
      </span>
    </p>
  );
}
