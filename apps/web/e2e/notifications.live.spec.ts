import { expect, request, test } from '@playwright/test';

/**
 * The real notification loop, with the actual API and database: register a fresh traveler, book
 * and pay for a real flight, then read what Booking and Ticketing generated in the inbox. A second
 * test drives the admin delay and cancellation operations and reads the flight-wide messages they
 * produce.
 *
 * The other notification tests stub the API at the network layer; this one proves the two halves
 * actually fit together. It needs a migrated, seeded database and both apps running, so it is
 * opt-in and skipped in the normal suite:
 *
 *   PowerShell:  $env:LIVE_E2E=1; pnpm --filter web exec playwright test e2e/notifications.live.spec.ts
 *   bash:        LIVE_E2E=1 pnpm --filter web exec playwright test e2e/notifications.live.spec.ts
 *
 * The admin test signs in with the local development administrator from the README; override it
 * with LIVE_ADMIN_EMAIL and LIVE_ADMIN_PASSWORD when the seed uses another account.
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

const ADMIN_EMAIL = process.env.LIVE_ADMIN_EMAIL ?? 'admin@example.com';
const ADMIN_PASSWORD = process.env.LIVE_ADMIN_PASSWORD ?? 'Admin-Local-2026!';

/** A far-future date, so the flight cannot collide with the seeded two-week schedule. */
function dateIn(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

test('US-NT-02-T30 an admin delay and cancellation reach the traveler once each', async ({
  page,
}) => {
  const baseURL = test.info().project.use.baseURL ?? 'http://localhost:3000';
  const admin = await request.newContext({ baseURL, extraHTTPHeaders: WRITE });

  try {
    const signedInAdmin = await admin.post('/api/users/sign-in', {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(signedInAdmin.status(), `sign in as ${ADMIN_EMAIL}`).toBe(200);

    // An isolated flight, so cancelling it cannot disturb a demo booking on the seeded schedule.
    const day = dateIn(60);
    let flight: { id: string; flightNumber: string } | undefined;
    for (let attempt = 0; attempt < 4 && !flight; attempt += 1) {
      const flightNumber = `MS${1000 + Math.floor(Math.random() * 9000)}`;
      const created = await admin.post('/api/admin/flights', {
        data: {
          flightNumber,
          airlineCode: 'MS',
          originCode: 'CAI',
          destinationCode: 'LHR',
          currency: 'EGP',
          scheduledDepartureUtc: `${day}T06:00:00Z`,
          scheduledArrivalUtc: `${day}T11:00:00Z`,
          fares: { ECONOMY: 1_500_000, BUSINESS: 6_000_000 },
          capacity: { ECONOMY: 50, BUSINESS: 10 },
        },
      });
      if (created.status() === 201) {
        flight = { ...((await created.json()) as { id: string }), flightNumber };
      } else {
        expect(created.status(), await created.text()).toBe(409);
      }
    }
    expect(flight, 'created an isolated flight').toBeTruthy();
    if (!flight) return;

    // Booking is setup here: its two notifications are already covered by the test above.
    const email = `delay-cancel-${Date.now()}-${crypto.randomUUID().slice(0, 8)}@example.com`;
    expect(
      (
        await page.request.post('/api/users/register', {
          headers: WRITE,
          data: { email, password: PASSWORD, name: 'Delay Cancel' },
        })
      ).status(),
    ).toBe(201);
    expect(
      (
        await page.request.post('/api/users/sign-in', {
          headers: WRITE,
          data: { email, password: PASSWORD },
        })
      ).status(),
    ).toBe(200);

    const search = await page.request.get(
      `/api/search/flights?origin=CAI&destination=LHR&date=${day}&adults=1&cabin=ECONOMY&pageSize=20`,
    );
    expect(search.status()).toBe(200);
    const { items } = (await search.json()) as SearchPage;
    const found = items.find((item) => item.flightId === flight.id);
    expect(found, 'the new flight is searchable').toBeTruthy();
    if (!found) return;

    const booking = await page.request.post('/api/bookings', {
      headers: { ...WRITE, 'idempotency-key': crypto.randomUUID() },
      data: {
        flightId: flight.id,
        cabin: 'ECONOMY',
        displayedTotal: found.total.amountMinor,
        passengers: [
          { firstName: 'Delay', lastName: 'Cancel', birthDate: '1990-01-01', type: 'ADULT' },
        ],
      },
    });
    expect(booking.status(), await booking.text()).toBe(201);
    const { reference } = (await booking.json()) as { reference: string };
    expect(
      (
        await page.request.post(`/api/bookings/${reference}/payments`, {
          headers: { ...WRITE, 'idempotency-key': crypto.randomUUID() },
          data: { token: 'tok_success' },
        })
      ).status(),
    ).toBe(201);

    // US-AD-02: a delay tells every owner on the flight, with both local departure times.
    const delayed = await admin.patch(`/api/admin/flights/${flight.id}/status`, {
      data: { status: 'DELAYED', estimatedDepartureUtc: `${day}T08:00:00Z` },
    });
    expect(delayed.status(), await delayed.text()).toBe(200);

    await page.goto('/account/notifications');
    await expect(page.getByTestId('unread-count')).toHaveText('3 unread');
    await expect(page.getByTestId('unread-badge')).toHaveText('3');
    await expect(
      page.getByText(`Flight ${flight.flightNumber} delayed`, { exact: true }),
    ).toHaveCount(1);
    await expect(page.getByText(/Original departure: .*New departure:/)).toBeVisible();
    // A flight-wide message has nothing specific to open, so its title is not a link.
    await expect(
      page.getByRole('link', { name: `Flight ${flight.flightNumber} delayed` }),
    ).toHaveCount(0);

    // US-AD-04: cancelling the flight cancels the booking and announces it once, not twice.
    const cancelled = await admin.post(`/api/admin/flights/${flight.id}/cancel`, {
      data: { reason: 'Aircraft maintenance' },
    });
    expect(cancelled.status(), await cancelled.text()).toBe(200);

    await page.reload();
    await expect(page.getByTestId('unread-count')).toHaveText('4 unread');
    await expect(page.getByTestId('unread-badge')).toHaveText('4');
    await expect(
      page.getByText(`Flight ${flight.flightNumber} cancelled`, { exact: true }),
    ).toHaveCount(1);
    await expect(page.getByText(/refunded in full/)).toBeVisible();
    await expect(
      page.getByRole('link', { name: `Flight ${flight.flightNumber} cancelled` }),
    ).toHaveCount(0);
    // The airline cancellation is announced by FlightCancelled; BookingCancelled stays silent.
    await expect(page.getByText(`Booking ${reference} cancelled`, { exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: `Booking ${reference} confirmed` })).toBeVisible();
  } finally {
    await admin.dispose();
  }
});
