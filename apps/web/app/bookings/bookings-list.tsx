'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { FormAlert } from '@/components/auth-card';
import { BlankPage, MAIN_LINK, Stamp } from '@/components/page-parts';
import { PlacePicture, placeOf } from '@/components/place-picture';
import { BUTTON_SECONDARY, CARD, FIGURE, HEADING, SIZE_MD } from '@/components/ui';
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
      <label className="flex cursor-pointer items-center gap-3 self-start text-lg">
        <input
          type="checkbox"
          checked={includeExpired}
          onChange={(event) => setIncludeExpired(event.target.checked)}
        />
        Show expired bookings
      </label>
      {upcoming.length + past.length === 0 ? (
        <BlankPage title="You have no trips yet.">
          <Link href="/search" className={`${MAIN_LINK} mt-2`}>
            Search flights
          </Link>
        </BlankPage>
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
        <p className="text-lg text-ink-soft">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-6">
          {items.map((item) => (
            <li
              key={item.reference}
              className={cn(
                CARD,
                'grid gap-x-6 gap-y-4 sm:items-center sm:p-5',
                placeOf(item.route.destination)
                  ? 'sm:grid-cols-[160px_1fr_auto]'
                  : 'sm:grid-cols-[1fr_auto]',
              )}
            >
              <PlacePicture
                code={item.route.destination}
                sizes="160px"
                cutOut
                className="hidden sm:block"
              />
              <div className="flex flex-col gap-2">
                <p className="flex flex-wrap items-center gap-4">
                  <span className={`${FIGURE} text-[40px]`}>
                    {item.route.origin} <span aria-hidden="true">→</span>
                    <span className="sr-only">to</span> {item.route.destination}
                  </span>
                  <Stamp label={statusLabel(item.status)} />
                </p>
                <p className="text-lg leading-snug text-ink-soft">
                  {dayOf(item.departureLocal)} · departs {timeOf(item.departureLocal)} · booking{' '}
                  {item.reference}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:justify-end">
                <p className={`${FIGURE} text-[32px]`}>{formatMoney(item.total)}</p>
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
