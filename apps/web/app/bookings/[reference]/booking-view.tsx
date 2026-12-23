'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { FormAlert } from '@/components/auth-card';
import { INK_LINK, MAIN_LINK, PAGE, Panel, StatusPill } from '@/components/page-parts';
import { PlacePicture } from '@/components/place-picture';
import { Sky } from '@/components/sky';
import {
  BUTTON_DANGER,
  BUTTON_QUIET,
  BUTTON_SECONDARY,
  LABEL,
  SIZE_LG,
  SIZE_MD,
} from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useSignInRedirect } from '@/lib/auth';
import { getFlight } from '@/lib/flights-api';
import { dayOf, formatInstant, formatMoney, timeOf } from '@/lib/format';
import {
  type BookingDetail,
  CANCELLABLE,
  cancelBooking,
  getBookingDetail,
  getReceipt,
  listTickets,
  statusLabel,
} from '@/lib/trips-api';

/** One booking: status, flights, passengers, receipt, tickets and history (US-BK-04, US-BK-05). */
export function BookingView() {
  const { reference } = useParams<{ reference: string }>();
  const booking = useQuery({
    queryKey: ['booking', reference],
    queryFn: () => getBookingDetail(reference),
    retry: false,
  });
  const signedOut = useSignInRedirect(booking.error);

  if (booking.isPending || signedOut) {
    return (
      <Sky
        narrow
        hour="dusk"
        title="Your booking"
        hint={<span role="status">Loading your booking…</span>}
      />
    );
  }
  if (booking.isError) {
    return (
      <>
        <Sky narrow hour="dusk" title="Your booking" />
        <div className={PAGE}>
          <FormAlert message={errorMessage(booking.error)} />
          <div>
            <Link href="/bookings" className={INK_LINK}>
              Back to my trips
            </Link>
          </div>
        </div>
      </>
    );
  }
  const detail = booking.data;
  const paid = detail.status !== 'PENDING_PAYMENT';

  return (
    <>
      <Sky narrow hour="dusk" title={`Booking ${detail.reference}`}>
        <div className="mt-5">
          <StatusPill label={statusLabel(detail.status)} testId="booking-status" />
        </div>
      </Sky>
      <div className={PAGE}>
        {!paid && <Actions booking={detail} />}
        <Flights booking={detail} />
        <Panel title="Passengers">
          <ul className="flex flex-col gap-2 text-base">
            {detail.passengers.map((passenger, index) => (
              <li key={index} className="flex justify-between gap-4">
                <span>
                  {passenger.firstName} {passenger.lastName} · {passenger.type.toLowerCase()}
                </span>
                <span>{formatMoney(passenger.fare)}</span>
              </li>
            ))}
          </ul>
          <p className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
            <span className={LABEL}>Total</span>
            <span data-testid="booking-total" className="font-story text-[26px] font-semibold">
              {formatMoney(detail.amount)}
            </span>
          </p>
        </Panel>
        {paid && <ReceiptPanel reference={detail.reference} />}
        {paid && <TicketsPanel reference={detail.reference} />}
        <Panel title="History">
          <ol className="flex flex-col gap-2 text-base">
            {detail.history.map((change) => (
              <li key={change.at} className="flex flex-wrap justify-between gap-x-4">
                <span>{statusLabel(change.to)}</span>
                <time dateTime={change.at} className="text-ink-soft">
                  {formatInstant(change.at)}
                </time>
              </li>
            ))}
          </ol>
        </Panel>
        {paid && <Actions booking={detail} />}
      </div>
    </>
  );
}

/** Pay an unpaid booking, or cancel one. Cancelling asks first, on the page, before it is sent. */
function Actions({ booking }: { booking: BookingDetail }) {
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const cancel = useMutation({
    mutationFn: () => cancelBooking(booking.reference),
    onSuccess: (cancelled) => {
      client.setQueryData(['booking', booking.reference], cancelled);
      setAsking(false);
      // The refund, the void tickets and the list all follow from the cancellation.
      for (const key of ['receipt', 'tickets']) {
        void client.invalidateQueries({ queryKey: [key, booking.reference] });
      }
      void client.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  if (!CANCELLABLE.has(booking.status)) return null;
  return (
    <div className="flex flex-col gap-4">
      <FormAlert message={cancel.isError ? errorMessage(cancel.error) : null} />
      <div className="flex flex-wrap gap-3">
        {booking.status === 'PENDING_PAYMENT' && (
          <Link href={`/bookings/${booking.reference}/pay`} className={MAIN_LINK}>
            Pay now
          </Link>
        )}
        {!asking && (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className={`${BUTTON_QUIET} ${SIZE_LG}`}
          >
            Cancel booking
          </button>
        )}
      </div>
      {asking && (
        <div className="flex flex-col gap-4 rounded-card border-2 border-danger bg-blush p-5">
          <p className="text-base font-bold">
            Cancel booking {booking.reference}? Its tickets become void, and anything you paid is
            refunded to the card.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => cancel.mutate()}
              disabled={cancel.isPending}
              className={`${BUTTON_DANGER} ${SIZE_LG}`}
            >
              {cancel.isPending ? 'Cancelling…' : 'Yes, cancel this booking'}
            </button>
            <button
              type="button"
              onClick={() => setAsking(false)}
              className={`${BUTTON_QUIET} ${SIZE_LG}`}
            >
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Flights({ booking }: { booking: BookingDetail }) {
  const flights = useQueries({
    queries: booking.segments.map((segment) => ({
      queryKey: ['flight', segment.flightId],
      queryFn: () => getFlight(segment.flightId),
      retry: false,
    })),
  });
  return (
    <Panel title="Flights">
      <ul className="flex flex-col gap-4">
        {flights.map(({ data: flight }, index) =>
          flight ? (
            <li key={flight.id} className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <PlacePicture
                code={flight.destination.code}
                sizes="140px"
                className="hidden w-[140px] sm:block"
              />
              <div className="min-w-0 flex-1 basis-[230px]">
                <p className="font-story text-[28px] leading-tight font-semibold">
                  {flight.origin.code} <span aria-hidden="true">→</span>
                  <span className="sr-only">to</span> {flight.destination.code}
                </p>
                <p className="text-[15px] text-ink-soft">
                  {flight.flightNumber} · {flight.airline.name} ·{' '}
                  {dayOf(flight.scheduledDepartureLocal)} · {timeOf(flight.scheduledDepartureLocal)}{' '}
                  to {timeOf(flight.scheduledArrivalLocal)} ·{' '}
                  {booking.cabin === 'ECONOMY' ? 'Economy' : 'Business'}
                </p>
              </div>
              <Link
                href={`/flights/${flight.id}`}
                aria-label={`Flight status for ${flight.flightNumber}`}
                className={`${BUTTON_QUIET} ${SIZE_MD}`}
              >
                Flight status
              </Link>
            </li>
          ) : (
            <li key={index} role="status" className="text-sm font-medium text-ink-soft">
              Loading the flight…
            </li>
          ),
        )}
      </ul>
    </Panel>
  );
}

/** What was paid, with which card, and the refund if there is one (US-PAY-05). */
function ReceiptPanel({ reference }: { reference: string }) {
  const receipt = useQuery({
    queryKey: ['receipt', reference],
    queryFn: () => getReceipt(reference),
    retry: false,
  });
  // No payment was ever made (cancelled before paying): there is nothing to show.
  if (!receipt.data) return null;
  const { amount, card, createdAt, refund } = receipt.data;
  return (
    <Panel title="Receipt">
      <p className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-sm font-medium">
          Paid {formatInstant(createdAt)}
          {card && ` · ${card.brand} ending ${card.last4}`}
        </span>
        <span data-testid="paid-amount" className="font-story text-[26px] font-semibold">
          {formatMoney(amount)}
        </span>
      </p>
      {refund && (
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-line pt-4">
          <span className="text-sm font-medium">
            {refund.status === 'SUCCEEDED' ? 'Refunded' : `Refund ${refund.status.toLowerCase()}`}
            {refund.resolvedAt && ` ${formatInstant(refund.resolvedAt)}`}
          </span>
          <span data-testid="refund-amount" className="font-story text-[26px] font-semibold">
            {formatMoney(refund.amount)}
          </span>
        </p>
      )}
    </Panel>
  );
}

function TicketsPanel({ reference }: { reference: string }) {
  const tickets = useQuery({
    queryKey: ['tickets', reference],
    queryFn: () => listTickets(reference),
    retry: false,
  });
  if (!tickets.data?.length) return null;
  return (
    <Panel title="Tickets">
      <ul className="flex flex-col gap-3">
        {tickets.data.map((ticket) => (
          <li
            key={ticket.ticketNumber}
            className="flex flex-wrap items-center justify-between gap-3 text-[15px]"
          >
            <span>
              <span className="font-bold">{ticket.passengerName}</span> ·{' '}
              {ticket.flight.flightNumber} {ticket.flight.origin.code} to{' '}
              {ticket.flight.destination.code} · ticket {ticket.ticketNumber}
            </span>
            <span className="flex items-center gap-3">
              <StatusPill label={statusLabel(ticket.status)} />
              <Link
                href={`/tickets/${ticket.ticketNumber}`}
                aria-label={`Open ticket ${ticket.ticketNumber}`}
                className={`${BUTTON_SECONDARY} ${SIZE_MD}`}
              >
                E-ticket
              </Link>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
