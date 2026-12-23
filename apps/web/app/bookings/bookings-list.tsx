'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { FormAlert } from '@/components/auth-card';
import { MAIN_LINK, StatusPill } from '@/components/page-parts';
import { PlacePicture, placeOf } from '@/components/place-picture';
import { BUTTON_SECONDARY, CARD, HEADING, SIZE_MD } from '@/components/ui';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/lib/api';
import { useSignInRedirect } from '@/lib/auth';
import { dayOf, formatMoney, timeOf } from '@/lib/format';
import { type BookingSummary, listBookings, statusLabel } from '@/lib/trips-api';

/** My bookings, split into upcoming and past as the API splits them (US-BK-06). */
export function BookingsList() {
  const [includeExpired, setIncludeExpired] = useState(false);
  const bookings = useQuery({
    queryKey: ['bookings', includeExpired],
    queryFn: () => listBookings(includeExpired),
    // Keep the list on screen while the other one loads, so ticking the box does not flash.
    placeholderData: (previous) => previous,
    retry: false,
  });
  const signedOut = useSignInRedirect(bookings.error);

  if (bookings.isPending || signedOut) return <p role="status">Loading your trips…</p>;
  if (bookings.isError) return <FormAlert message={errorMessage(bookings.error)} />;
  const { upcoming, past } = bookings.data;

  return (
    <>
      <label className="flex items-center gap-3 self-start text-sm font-bold">
        <input
          type="checkbox"
          checked={includeExpired}
          onChange={(event) => setIncludeExpired(event.target.checked)}
          className="size-4 accent-ink"
        />
        Show expired bookings
      </label>
      {upcoming.length + past.length === 0 ? (
        <div className={`${CARD} flex flex-col items-start gap-5`}>
          <p className="font-story text-2xl font-semibold">You have no trips yet.</p>
          <Link href="/search" className={MAIN_LINK}>
            Search flights
          </Link>
        </div>
      ) : (
        <>
          <Group title="Upcoming" items={upcoming} empty="Nothing coming up." />
          <Group title="Past" items={past} empty="No past trips." />
        </>
      )}
    </>
  );
}

function Group({ title, items, empty }: { title: string; items: BookingSummary[]; empty: string }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h2 className={HEADING}>{title}</h2>
      {items.length === 0 ? (
        <p className="text-base text-ink-soft">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li
              key={item.reference}
              className={cn(
                CARD,
                'grid gap-x-6 gap-y-4 sm:items-center sm:p-5',
                placeOf(item.route.destination)
                  ? 'sm:grid-cols-[140px_1fr_auto]'
                  : 'sm:grid-cols-[1fr_auto]',
              )}
            >
              <PlacePicture
                code={item.route.destination}
                sizes="140px"
                className="hidden sm:block"
              />
              <div className="flex flex-col gap-2">
                <p className="flex flex-wrap items-center gap-3">
                  <span className="font-story text-[28px] leading-none font-semibold">
                    {item.route.origin} <span aria-hidden="true">→</span>
                    <span className="sr-only">to</span> {item.route.destination}
                  </span>
                  <StatusPill label={statusLabel(item.status)} />
                </p>
                <p className="text-[15px] text-ink-soft">
                  {dayOf(item.departureLocal)} · departs {timeOf(item.departureLocal)} · booking{' '}
                  {item.reference}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:justify-end">
                <p className="font-story text-[22px] font-semibold">{formatMoney(item.total)}</p>
                <Link
                  href={`/bookings/${item.reference}`}
                  aria-label={`View booking ${item.reference}`}
                  className={`${BUTTON_SECONDARY} ${SIZE_MD}`}
                >
                  View
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
