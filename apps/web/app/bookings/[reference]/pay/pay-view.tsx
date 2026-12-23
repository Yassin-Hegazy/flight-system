'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { FormAlert, SUBMIT_CLASS } from '@/components/auth-card';
import { INK_LINK, PAGE } from '@/components/page-parts';
import { Sky } from '@/components/sky';
import { CARD, CARD_DARK, LABEL, LABEL_ON_DARK } from '@/components/ui';
import { ApiError, errorMessage } from '@/lib/api';
import { isUnauthenticated } from '@/lib/auth';
import { type Booking, getBooking, payBooking, type Payment } from '@/lib/booking-api';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

// Payments are mocked: these two tokens are the gateway's test cards.
const CARDS = [
  { token: 'tok_success', label: 'Test card that is accepted' },
  { token: 'tok_declined', label: 'Test card that is declined' },
];

/** The payment page's sky and content, whatever state the booking is in. */
function Frame({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <Sky narrow hour="late" title={title} hint={hint} className="max-w-[880px]" />
      <div className={cn(PAGE, 'max-w-[880px]')}>{children}</div>
    </>
  );
}

/** The current time, refreshed every second, for the hold countdown. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const clock = (milliseconds: number) => {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

/** The hold countdown, payment and declined-card retry (US-BK-02, US-PAY-01, US-PAY-02). */
export function PayView() {
  const { reference } = useParams<{ reference: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const booking = useQuery({
    queryKey: ['booking', reference],
    queryFn: () => getBooking(reference),
    retry: false,
  });

  const signedOut = isUnauthenticated(booking.error);
  useEffect(() => {
    if (signedOut) router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, pathname, router]);

  if (booking.isPending || signedOut) {
    return <Frame title="Payment" hint={<span role="status">Loading your booking…</span>} />;
  }
  if (booking.isError) {
    return (
      <Frame title="Payment">
        <FormAlert message={errorMessage(booking.error)} />
        <div>
          <Link href="/search" className={INK_LINK}>
            Back to search
          </Link>
        </div>
      </Frame>
    );
  }
  return <Checkout booking={booking.data} />;
}

function Checkout({ booking }: { booking: Booking }) {
  const now = useNow();
  // The payment made on this page, kept for the confirmation (it carries the card).
  const [payment, setPayment] = useState<Payment>();

  const hint = `Booking ${booking.reference}`;

  if (booking.status !== 'PENDING_PAYMENT') {
    const paid = booking.status === 'CONFIRMED' || booking.status === 'TICKETED';
    return (
      <Frame title={paid ? 'Booking confirmed' : 'Booking closed'} hint={hint}>
        <Summary booking={booking} payment={payment} paid={paid} />
        <div>
          <Link href={`/bookings/${booking.reference}`} className={INK_LINK}>
            View booking and tickets
          </Link>
        </div>
      </Frame>
    );
  }

  const left = booking.expiresAt ? Date.parse(booking.expiresAt) - now : 0;
  if (left <= 0) {
    return (
      <Frame title="Hold expired" hint={hint}>
        <p className={`${CARD} text-lg font-semibold`}>
          The hold on these seats has expired. Nothing was charged; search again to book.
        </p>
        <div>
          <Link href="/search" className={INK_LINK}>
            Back to search
          </Link>
        </div>
      </Frame>
    );
  }

  return (
    <Frame title="Payment" hint={hint}>
      <div className={`${CARD_DARK} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <p className={LABEL_ON_DARK}>Seats held for</p>
          {/* Not announced every second; the value is there when a screen reader asks for it. */}
          <p
            role="timer"
            aria-live="off"
            className="mt-1 font-story text-[52px] leading-none font-semibold tabular-nums"
          >
            {clock(left)}
          </p>
        </div>
        <p className="max-w-[320px] text-[15px] font-medium">
          Pay before the time runs out, or the seats go back on sale and the booking closes.
        </p>
      </div>
      <PayForm booking={booking} onPaid={setPayment} />
      <Summary booking={booking} paid={false} />
    </Frame>
  );
}

function PayForm({ booking, onPaid }: { booking: Booking; onPaid: (payment: Payment) => void }) {
  const client = useQueryClient();
  const [token, setToken] = useState(CARDS[0].token);
  // One key per payment attempt: kept if the request never got an answer, new after one.
  const idempotencyKey = useRef<string | null>(null);

  const payment = useMutation({
    mutationFn: () => {
      idempotencyKey.current ??= crypto.randomUUID();
      return payBooking(booking.reference, token, idempotencyKey.current);
    },
    onSuccess: (made) => {
      idempotencyKey.current = null;
      onPaid(made);
      return client.invalidateQueries({ queryKey: ['booking', booking.reference] });
    },
    onError: (error) => {
      if (error instanceof ApiError) idempotencyKey.current = null;
    },
  });

  const reason = payment.error instanceof ApiError ? payment.error.body.fieldErrors?.reason : '';
  const pay = (event: FormEvent) => {
    event.preventDefault();
    payment.mutate();
  };

  return (
    <form onSubmit={pay} aria-label="Payment" className={`${CARD} flex flex-col gap-5`}>
      {payment.isError && (
        <FormAlert
          message={`${errorMessage(payment.error)}${reason ? ` Reason: ${reason.replaceAll('_', ' ')}.` : ''} You can try again with another card.`}
        />
      )}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-story text-[22px] font-semibold">Card</legend>
        {CARDS.map((card) => (
          <label
            key={card.token}
            className="flex cursor-pointer items-center gap-3 rounded-field border border-input p-4 text-base font-medium has-checked:border-scarf has-checked:bg-cream"
          >
            <input
              type="radio"
              name="card"
              value={card.token}
              checked={token === card.token}
              onChange={() => setToken(card.token)}
              className="size-4 accent-scarf"
            />
            {card.label}
          </label>
        ))}
        <p className="text-sm text-ink-soft">Payments are simulated. No real card is charged.</p>
      </fieldset>
      <button type="submit" disabled={payment.isPending} className={SUBMIT_CLASS}>
        {payment.isPending ? 'Paying…' : `Pay ${formatMoney(booking.amount)}`}
      </button>
    </form>
  );
}

function Summary({
  booking,
  payment,
  paid,
}: {
  booking: Booking;
  payment?: Payment;
  paid: boolean;
}) {
  return (
    <section aria-label="Booking summary" className={`${CARD} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className={LABEL}>
          {paid ? 'Paid' : booking.status === 'PENDING_PAYMENT' ? 'To pay' : 'Status'}
        </p>
        <p className="font-story text-[26px] font-semibold">
          {paid || booking.status === 'PENDING_PAYMENT'
            ? formatMoney(booking.amount)
            : booking.status.replaceAll('_', ' ').toLowerCase()}
        </p>
      </div>
      {payment?.card && (
        <p className="text-[15px] font-medium">
          {payment.card.brand} ending {payment.card.last4}
        </p>
      )}
      <ul className="flex flex-col gap-2 border-t border-line pt-4 text-base">
        {booking.passengers.map((passenger, index) => (
          <li key={index} className="flex justify-between gap-4">
            <span>
              {passenger.firstName} {passenger.lastName}
            </span>
            <span>{formatMoney(passenger.fare)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
