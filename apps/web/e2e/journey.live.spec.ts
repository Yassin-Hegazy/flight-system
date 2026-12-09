import { expect, type Page, test } from '@playwright/test';

/**
 * The traveler's whole journey through the real system: browser, Next.js, the NestJS API and
 * PostgreSQL, with nothing stubbed. A horizontal E2E test across Search, Booking, Inventory,
 * Payments and Ticketing (Lab 9).
 *
 * Every other spec in this folder stubs the API at the network layer to test one screen in
 * isolation; this one proves the screens and the API work together. It needs a migrated, seeded
 * database (`pnpm bootstrap`) and both apps running, so it is opt-in:
 *
 *   PowerShell:  $env:LIVE_E2E=1; pnpm --filter web exec playwright test e2e/journey.live.spec.ts
 *   bash:        LIVE_E2E=1 pnpm --filter web exec playwright test e2e/journey.live.spec.ts
 *
 * It signs in as the demo traveler from the README; override with LIVE_TRAVELER_EMAIL and
 * LIVE_TRAVELER_PASSWORD. Each run books one seat on a demo flight.
 */
test.skip(
  process.env.LIVE_E2E !== '1',
  'Set LIVE_E2E=1 with both apps and a seeded database running.',
);

const EMAIL = process.env.LIVE_TRAVELER_EMAIL ?? 'traveler@example.com';
const PASSWORD = process.env.LIVE_TRAVELER_PASSWORD ?? 'Traveler-Local-2026!';

/** A local date `days` from today, as the date field wants it: YYYY-MM-DD. */
function daysAhead(days: number): string {
  const today = new Date();
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

async function signIn(page: Page) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/sign-in/);
}

test('US-BK-01-T30 live: a signed-in traveler searches, books, pays and opens the e-ticket', async ({
  page,
}) => {
  test.setTimeout(90_000);

  // Given a signed-in traveler on the search page
  await signIn(page);
  await page.goto('/search');

  // When they search Cairo to London three days ahead
  await page.getByLabel('From', { exact: true }).fill('CAI');
  await page.getByLabel('To', { exact: true }).fill('LHR');
  await page.getByLabel('Departure date').fill(daysAhead(3));
  await page.getByRole('button', { name: 'Search flights' }).click();

  // Then real results come back from the API, and they book the first one
  const first = page.getByTestId('search-result').first();
  await expect(first).toBeVisible();
  await first.getByRole('link', { name: /^Book / }).click();
  await expect(page).toHaveURL(/\/book\?flightId=/);

  // When they name the passenger and hold the seat
  const adult = page.getByRole('group', { name: 'Passenger 1, adult' });
  await adult.getByLabel('First name').fill('Live');
  await adult.getByLabel('Last name').fill('Journey');
  await adult.getByLabel('Date of birth').fill('1995-03-14');
  await page.getByRole('button', { name: 'Hold seats and continue' }).click();

  // Then the seat is held while they pay with the test card
  await expect(page).toHaveURL(/\/bookings\/[A-Z0-9]{6}\/pay$/);
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByLabel('Test card that is accepted').check();
  await page.getByRole('button', { name: /^Pay / }).click();

  // And the booking is confirmed
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible();

  // When they open the booking, its ticket has been issued, and the e-ticket opens
  await page.getByRole('link', { name: 'View booking and tickets' }).click();
  await expect(page).toHaveURL(/\/bookings\/[A-Z0-9]{6}$/);
  const ticket = page.getByRole('link', { name: /^Open ticket / }).first();
  await expect(async () => {
    await page.reload();
    await expect(ticket).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await ticket.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Ticket \d{13}$/);
  await expect(page.getByText('Live Journey', { exact: false }).first()).toBeVisible();
});
