import { expect, test } from '@playwright/test';

/**
 * The real notification loop, with the actual API and database: register a fresh traveler, book
 * and pay for a real flight, then read what Booking and Ticketing generated in the inbox.
 *
 * The other notification tests stub the API at the network layer; this one proves the two halves
 * actually fit together. It needs a migrated, seeded database and both apps running, so it is
 * opt-in and skipped in the normal suite:
 *
 *   PowerShell:  $env:LIVE_E2E=1; pnpm --filter web exec playwright test e2e/notifications.live.spec.ts
 *   bash:        LIVE_E2E=1 pnpm --filter web exec playwright test e2e/notifications.live.spec.ts
 */
test.skip(
  process.env.LIVE_E2E !== '1',
  'Set LIVE_E2E=1 with both apps and a seeded database running.',
);

const PASSWORD = 'Live-Notifications-2026!';
const WRITE = { 'x-requested-with': 'fetch' };

/** Tomorrow, as the search API wants it: a real local date, YYYY-MM-DD. */
function tomorrow(): string {
  const today = new Date();
  const next = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const month = String(next.getMonth() + 1).padStart(2, '0');
  const day = String(next.getDate()).padStart(2, '0');
  return `${next.getFullYear()}-${month}-${day}`;
}

interface SearchPage {
  items: { flightId: string; total: { amountMinor: number } }[];
}

test('US-NT-04-T30 a paid booking reaches the inbox and stays read after a reload', async ({
  page,
}) => {
  // A brand-new account makes the expected unread count exact and leaves demo accounts alone.
  const email = `notifications-${Date.now()}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const registered = await page.request.post('/api/users/register', {
    headers: WRITE,
    data: { email, password: PASSWORD, name: 'Live Notifications' },
  });
  expect(registered.status(), await registered.text()).toBe(201);

  const signedIn = await page.request.post('/api/users/sign-in', {
    headers: WRITE,
    data: { email, password: PASSWORD },
  });
  expect(signedIn.status()).toBe(200);

  // A real, currently bookable flight from the seeded catalogue.
  const search = await page.request.get(
    `/api/search/flights?origin=CAI&destination=LHR&date=${tomorrow()}&adults=1&cabin=ECONOMY&pageSize=1`,
  );
  expect(search.status()).toBe(200);
  const { items } = (await search.json()) as SearchPage;
  expect(items.length, 'the seeded catalogue has a CAI → LHR flight tomorrow').toBeGreaterThan(0);
  const flight = items[0];

  const booking = await page.request.post('/api/bookings', {
    headers: { ...WRITE, 'idempotency-key': crypto.randomUUID() },
    data: {
      flightId: flight.flightId,
      cabin: 'ECONOMY',
      displayedTotal: flight.total.amountMinor,
      passengers: [
        { firstName: 'Live', lastName: 'Tester', birthDate: '1990-01-01', type: 'ADULT' },
      ],
    },
  });
  expect(booking.status()).toBe(201);
  const { reference } = (await booking.json()) as { reference: string };

  const paid = await page.request.post(`/api/bookings/${reference}/payments`, {
    headers: { ...WRITE, 'idempotency-key': crypto.randomUUID() },
    data: { token: 'tok_success' },
  });
  expect(paid.status()).toBe(201);

  // The inbox reads what Booking and Ticketing really wrote for this booking.
  await page.goto('/account/notifications');
  await expect(page.getByTestId('unread-count')).toHaveText('2 unread');
  await expect(page.getByTestId('unread-badge')).toHaveText('2');
  await expect(page.getByRole('link', { name: `Booking ${reference} confirmed` })).toBeVisible();
  await expect(
    page.getByRole('link', { name: `Tickets for ${reference} are ready` }),
  ).toBeVisible();
  // Newest first: the ticket is issued after the confirmation.
  await expect(page.getByRole('link', { name: /are ready$/ })).toHaveAttribute(
    'href',
    `/bookings/${reference}`,
  );

  // Marking all read persists through the API, not only in the query cache.
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByTestId('unread-count')).toHaveText('0 unread');
  await expect(page.getByTestId('unread-badge')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('unread-count')).toHaveText('0 unread');
  await expect(page.getByRole('link', { name: `Booking ${reference} confirmed` })).toBeVisible();

  // The email preference round-trips through the same API.
  const bookingEmails = page.getByRole('checkbox', { name: 'Booking confirmed' });
  await expect(bookingEmails).not.toBeChecked();
  await bookingEmails.check();
  await expect(page.getByText('Email preference saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Booking confirmed' })).toBeChecked();
});
