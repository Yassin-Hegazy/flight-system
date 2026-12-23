'use client';

import { useQuery } from '@tanstack/react-query';
import { Plane } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormAlert } from '@/components/auth-card';
import { INK_LINK, PAGE_WIDE, StatusPill } from '@/components/page-parts';
import { PlacePicture } from '@/components/place-picture';
import { Sky } from '@/components/sky';
import {
  BUTTON_PRIMARY,
  CARD,
  CARD_DARK,
  HEADING,
  LABEL,
  LABEL_ON_DARK,
  SIZE_LG,
} from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useSignInRedirect } from '@/lib/auth';
import { dayOf, formatDuration, formatInstant, formatMoney, timeOf } from '@/lib/format';
import {
  type BookingDetail,
  getBookingDetail,
  getETicket,
  getTicket,
  listTickets,
  statusLabel,
  type Ticket,
} from '@/lib/trips-api';

const CABIN = { ECONOMY: 'Economy', BUSINESS: 'Business' } as const;

/** One ticket, laid out as Figma's e-ticket page (US-TK-02, US-TK-04). */
export function TicketView() {
  const { number } = useParams<{ number: string }>();
  const ticket = useQuery({
    queryKey: ['ticket', number],
    queryFn: () => getTicket(number),
    retry: false,
  });
  const pass = useQuery({
    queryKey: ['e-ticket', number],
    queryFn: () => getETicket(number),
    retry: false,
  });
  const reference = ticket.data?.bookingReference;
  // The booking adds the other legs and the fares; the ticket page still works without it.
  const booking = useQuery({
    queryKey: ['booking', reference],
    queryFn: () => getBookingDetail(reference!),
    enabled: Boolean(reference),
    retry: false,
  });
  const siblings = useQuery({
    queryKey: ['tickets', reference],
    queryFn: () => listTickets(reference!),
    enabled: Boolean(reference),
    retry: false,
  });
  const failure = ticket.error ?? pass.error;
  const signedOut = useSignInRedirect(failure);
  if (signedOut || (!failure && (ticket.isPending || pass.isPending))) {
    return (
      <Sky hour="dusk" title="Your ticket" hint={<span role="status">Loading the ticket…</span>} />
    );
  }
  if (!ticket.data || !pass.data) {
    return (
      <>
        <Sky hour="dusk" title="Your ticket" />
        <div className={PAGE_WIDE}>
          <FormAlert message={errorMessage(failure)} />
          <div>
            <Link href="/bookings" className={INK_LINK}>
              Back to my trips
            </Link>
          </div>
        </div>
      </>
    );
  }
  const t = ticket.data;
  const legs = legsOf(t, siblings.data);

  return (
    <>
      <Sky hour="dusk" title={`Ticket ${t.ticketNumber}`}>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <StatusPill label={statusLabel(t.status)} testId="ticket-status" />
          <nav aria-label="Breadcrumb" className="text-base font-medium">
            <Link
              href="/bookings"
              className="underline underline-offset-4 focus-visible:outline-white"
            >
              My trips
            </Link>
            <span aria-hidden="true"> / </span>
            <Link
              href={`/bookings/${t.bookingReference}`}
              className="underline underline-offset-4 focus-visible:outline-white"
            >
              Booking {t.bookingReference}
            </Link>
          </nav>
        </div>
      </Sky>
      <div className={PAGE_WIDE}>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_382px]">
          <div className="flex min-w-0 flex-col gap-6">
            <Journey
              ticket={t}
              legs={legs}
              passengers={booking.data?.passengers.length}
              voidMarking={pass.data.voidMarking}
            />
            <Essentials ticket={t} />
            <Advisory void={pass.data.voidMarking !== null} />
          </div>
          <div className="flex flex-col gap-6">
            <FareSummary booking={booking.data} trip={tripLabel(legs)} />
            <Document ticket={t} />
            <PlacePicture code={t.flight.destination.code} sizes="382px" />
          </div>
        </div>
      </div>
    </>
  );
}

/** This passenger's tickets on the booking, in departure order; the opened one if the list is not in yet. */
function legsOf(ticket: Ticket, all: Ticket[] | undefined): Ticket[] {
  const mine = (all ?? []).filter((other) => other.passengerName === ticket.passengerName);
  const legs = mine.some((other) => other.ticketNumber === ticket.ticketNumber) ? mine : [ticket];
  return [...legs].sort(
    (a, b) =>
      new Date(a.flight.scheduledDepartureLocal).getTime() -
      new Date(b.flight.scheduledDepartureLocal).getTime(),
  );
}

const isRoundTrip = (legs: Ticket[]) =>
  legs.length === 2 && legs[0].flight.origin.code === legs[1].flight.destination.code;

const tripLabel = (legs: Ticket[]) =>
  isRoundTrip(legs) ? 'Round trip' : legs.length > 1 ? 'Multi-flight' : 'One way';

interface JourneyProps {
  ticket: Ticket;
  legs: Ticket[];
  passengers?: number;
  voidMarking: string | null;
}

/** The trip card: route, cabin and party, then one block per flight. Printing keeps only this. */
function Journey({ ticket, legs, passengers, voidMarking }: JourneyProps) {
  const first = legs[0].flight;
  const people = passengers ?? 1;
  const arrow = isRoundTrip(legs) ? '↔' : '→';
  return (
    <section
      aria-label="E-ticket"
      className={`${CARD} relative flex flex-col gap-5 print:break-inside-avoid`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-story text-[clamp(1.75rem,3.5vw,38px)] leading-tight font-semibold tracking-[-0.01em]">
            {first.origin.city} {arrow} {first.destination.city}
          </h2>
          <p className={`mt-2 ${LABEL}`}>
            {tripLabel(legs)} · {CABIN[ticket.cabin]} · {people}{' '}
            {people === 1 ? 'passenger' : 'passengers'}
          </p>
          <p className="mt-2 text-base font-semibold">
            {ticket.passengerName} · {ticket.flight.airline.name}
          </p>
        </div>
        <span className="rounded-full bg-cream px-4 py-2 text-sm font-semibold">
          Booking {ticket.bookingReference}
        </span>
      </div>
      <hr className="border-line" />
      {legs.map((leg, index) => (
        <Leg
          key={leg.ticketNumber}
          leg={leg}
          label={
            legs.length === 1
              ? 'Outbound'
              : isRoundTrip(legs)
                ? ['Outbound', 'Return'][index]
                : `Flight ${index + 1}`
          }
          current={leg.ticketNumber === ticket.ticketNumber}
        />
      ))}
      {voidMarking && (
        <p
          data-testid="void-marking"
          className="rounded-inset border-2 border-danger bg-sheet px-5 py-4 text-center font-story text-[40px] leading-none font-semibold tracking-[0.2em] text-danger"
        >
          {voidMarking}
        </p>
      )}
      <p className="text-[13px] text-ink-soft">
        Times are local to each airport. Booking {ticket.bookingReference} · ticket{' '}
        {ticket.ticketNumber}.
      </p>
    </section>
  );
}

const minutesBetween = (from: string, to: string) =>
  Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000);

/** "Same day", "Next day", or the arrival's own day. Both are dates at their own airport. */
function arrivalDay(departure: string, arrival: string): string {
  const days = (Date.parse(arrival.slice(0, 10)) - Date.parse(departure.slice(0, 10))) / 86_400_000;
  if (days === 0) return 'Same day';
  return days === 1 ? 'Next day' : dayOf(arrival);
}

function Leg({ leg, label, current }: { leg: Ticket; label: string; current: boolean }) {
  const f = leg.flight;
  const departs = f.scheduledDepartureLocal;
  const arrives = f.scheduledArrivalLocal;
  return (
    <div
      role="group"
      aria-label={`${label}, ${f.flightNumber}`}
      className="relative flex flex-col gap-5 rounded-inset bg-cream p-5 sm:px-[22px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-base font-semibold">
          {label} · {dayOf(departs)}
        </p>
        <span className="rounded-full bg-sheet px-4 py-1.5 text-[13px] font-medium text-ink-soft">
          Nonstop
        </span>
      </div>
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:gap-3">
        <div>
          <time
            dateTime={departs}
            data-testid={current ? 'departs' : undefined}
            className="block font-story text-[clamp(1.625rem,4vw,42px)] leading-none font-semibold"
          >
            {timeOf(departs)}
          </time>
          <p className="mt-2 text-[15px] font-semibold">
            {f.origin.code} · {f.origin.city}
          </p>
        </div>
        <div className="flex flex-col items-center gap-1 sm:px-2">
          <div aria-hidden="true" className="flex w-full max-w-[314px] items-center">
            <span className="size-2.5 shrink-0 rounded-full bg-ink" />
            <span className="h-0 flex-1 border-t-2 border-dashed border-input" />
            <Plane className="mx-1 size-6 shrink-0 rotate-45 text-scarf" />
            <span className="h-0 flex-1 border-t-2 border-dashed border-input" />
            <span className="size-2.5 shrink-0 rounded-full bg-ink" />
          </div>
          <span className="sr-only">to</span>
          <p className="text-center text-[13px] font-medium text-ink-soft">
            {formatDuration(minutesBetween(departs, arrives))} · Direct
          </p>
        </div>
        <div className="text-right">
          <time
            dateTime={arrives}
            data-testid={current ? 'arrives' : undefined}
            className="block font-story text-[clamp(1.625rem,4vw,42px)] leading-none font-semibold"
          >
            {timeOf(arrives)}
          </time>
          <p className="mt-2 text-[15px] font-semibold">
            {f.destination.code} · {f.destination.city}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-t border-line pt-4 sm:grid-cols-3">
        <Detail label="Flight">
          {f.flightNumber}
          {current && (
            <span className="ml-2 text-[13px] font-medium text-ink-soft">· this ticket</span>
          )}
        </Detail>
        <Detail label="Ticket">{leg.ticketNumber}</Detail>
        <Detail label="Arrives" className="sm:text-right">
          {arrivalDay(departs, arrives)}
        </Detail>
      </dl>
    </div>
  );
}

function Detail({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className={LABEL}>{label}</dt>
      <dd className="mt-1 text-base font-semibold">{children}</dd>
    </div>
  );
}

/** Each passenger's fare and the booking total, as the API priced them. */
function FareSummary({ booking, trip }: { booking?: BookingDetail; trip: string }) {
  return (
    <section aria-label="Fare summary" className={`${CARD} flex flex-col gap-4`}>
      <div>
        <h2 className={HEADING}>Fare summary</h2>
        {booking && (
          <p className="mt-1 text-sm text-ink-soft">
            {trip} · {booking.passengers.length}{' '}
            {booking.passengers.length === 1 ? 'passenger' : 'passengers'} ·{' '}
            {booking.amount.currency}
          </p>
        )}
      </div>
      {!booking ? (
        <p role="status" className="text-sm text-ink-soft">
          Loading the fare…
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-3 border-t border-line pt-4">
            {booking.passengers.map((passenger) => (
              <li
                key={`${passenger.firstName}-${passenger.lastName}-${passenger.birthDate}`}
                className="flex items-baseline justify-between gap-4 text-base"
              >
                <span className="font-medium">
                  {passenger.firstName} {passenger.lastName}
                </span>
                <span className="font-semibold">{formatMoney(passenger.fare)}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-end justify-between gap-4 border-t border-line pt-4">
            <span className={LABEL}>Booking total</span>
            <span
              data-testid="fare-total"
              className="font-story text-[clamp(1.5rem,3vw,34px)] leading-none font-semibold"
            >
              {formatMoney(booking.amount)}
            </span>
          </div>
        </>
      )}
    </section>
  );
}

function Document({ ticket }: { ticket: Ticket }) {
  return (
    <section aria-label="Your document" className={`${CARD_DARK} flex flex-col gap-4 print:hidden`}>
      <h2 className={HEADING}>Your document</h2>
      <div>
        <p className={LABEL_ON_DARK}>E-ticket</p>
        <p className="mt-1 text-xl font-semibold">{ticket.ticketNumber}</p>
      </div>
      <div>
        <p className={LABEL_ON_DARK}>Booking reference</p>
        <p className="mt-1 text-xl font-semibold">{ticket.bookingReference}</p>
      </div>
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className={`${BUTTON_PRIMARY} ${SIZE_LG} focus-visible:outline-white`}
        >
          Print e-ticket
        </button>
        <Link
          href={`/bookings/${ticket.bookingReference}`}
          className="text-center text-[15px] font-semibold underline underline-offset-4 focus-visible:outline-white"
        >
          Back to booking {ticket.bookingReference}
        </Link>
      </div>
    </section>
  );
}

function Essentials({ ticket }: { ticket: Ticket }) {
  return (
    <section aria-label="Passenger and travel essentials" className={`${CARD} flex flex-col gap-5`}>
      <div>
        <h2 className={HEADING}>Passenger and travel details</h2>
      </div>
      <dl className="grid gap-5 border-t border-line pt-5 sm:grid-cols-3">
        <Detail label="Passenger">{ticket.passengerName}</Detail>
        <Detail label="Cabin">{CABIN[ticket.cabin]}</Detail>
        <Detail label="Ticket number">{ticket.ticketNumber}</Detail>
        <Detail label="Issued">{formatInstant(ticket.issuedAt)}</Detail>
        <Detail label="Ticket status">{statusLabel(ticket.status)}</Detail>
        <Detail label="Flight status">{statusLabel(ticket.flight.status)}</Detail>
      </dl>
    </section>
  );
}

function Advisory({ void: isVoid }: { void: boolean }) {
  return (
    <aside className="flex flex-col gap-3 rounded-card bg-cream p-6 print:hidden">
      <p className={HEADING}>{isVoid ? 'This ticket is void.' : 'Good to know.'}</p>
      <p className="text-[15px]">
        {isVoid
          ? 'It no longer entitles anyone to travel. Any refund is shown on the booking’s receipt.'
          : 'Times are local to each airport. Bring a photo ID matching the passenger name, and arrive early for check-in.'}
      </p>
      <p className="text-sm text-ink-soft">
        Delays and changes to this flight also reach your inbox.
      </p>
    </aside>
  );
}
