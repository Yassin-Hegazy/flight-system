import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route, test } from '@playwright/test';

/**
 * The search page from the traveler's side: form → results → sort → reorder, errors beside their
 * field, empty states, accessibility and layout. Runs in Chromium, Firefox and at 375 px
 * (NFR-COMP-01).
 *
 * The API is stubbed at the browser's network layer: the E2E database in CI has no schema, and
 * the API's own search behaviour is covered against PostgreSQL by apps/api/test/search.int-spec.ts.
 * The stub returns results already in the order the API would send for each sort key, so these
 * tests prove the page asks again and renders what it gets, never that it sorts.
 */

const money = (amountMinor: number) => ({ amountMinor, currency: 'EGP' });
const CAIRO = { code: 'CAI', name: 'Cairo International', city: 'Cairo', timezone: 'Africa/Cairo' };
const HEATHROW = { code: 'LHR', name: 'Heathrow', city: 'London', timezone: 'Europe/London' };
const ISTANBUL = {
  code: 'IST',
  name: 'Istanbul Airport',
  city: 'Istanbul',
  timezone: 'Europe/Istanbul',
};

function flight(number: string, airline: string, departs: string, arrives: string, fare: number) {
  const departureLocal = `2026-12-10T${departs}+02:00`;
  const arrivalLocal = `2026-12-10T${arrives}+00:00`;
  return {
    flightId: `id-${number}`,
    flightNumber: number,
    airline: { code: number.slice(0, 2), name: airline },
    origin: CAIRO,
    destination: HEATHROW,
    departureLocal,
    arrivalLocal,
    departureUtc: '2026-12-10T07:00:00.000Z',
    arrivalUtc: '2026-12-10T12:00:00.000Z',
    status: 'SCHEDULED',
    durationMinutes: 300,
    stops: 0,
    cabin: 'ECONOMY',
    availableSeats: 100,
    adultFare: money(fare),
    total: money(fare * 2),
    breakdown: [
      { passengerType: 'ADULT', count: 2, unitPrice: money(fare), amount: money(fare * 2) },
    ],
    legs: [
      {
        flightId: `id-${number}`,
        flightNumber: number,
        airline: { code: number.slice(0, 2), name: airline },
        origin: CAIRO,
        destination: HEATHROW,
        departureLocal,
        arrivalLocal,
        departureUtc: '2026-12-10T07:00:00.000Z',
        arrivalUtc: '2026-12-10T12:00:00.000Z',
        status: 'SCHEDULED',
        durationMinutes: 300,
      },
    ],
  };
}

const MS777 = flight('MS777', 'EgyptAir', '09:00', '12:00', 1_500_000);
const BA155 = flight('BA155', 'British Airways', '13:00', '16:30', 1_200_000);
const MS779 = flight('MS779', 'EgyptAir', '06:00', '09:40', 1_800_000);

/** US-FS-08: a one-stop itinerary through Istanbul, shown beside the nonstop flights. */
const CONNECTION = {
  flightId: 'id-MS701~id-BA675',
  flightNumber: 'MS701 + BA675',
  airline: { code: 'MS', name: 'EgyptAir' },
  origin: CAIRO,
  destination: HEATHROW,
  departureLocal: '2026-12-10T08:00+02:00',
  arrivalLocal: '2026-12-10T14:00+00:00',
  departureUtc: '2026-12-10T06:00:00.000Z',
  arrivalUtc: '2026-12-10T14:00:00.000Z',
  status: 'SCHEDULED',
  durationMinutes: 480,
  stops: 1,
  cabin: 'ECONOMY',
  availableSeats: 40,
  adultFare: money(450_000),
  total: money(900_000),
  breakdown: [
    { passengerType: 'ADULT', count: 2, unitPrice: money(450_000), amount: money(900_000) },
  ],
  legs: [
    {
      flightId: 'id-MS701',
      flightNumber: 'MS701',
      airline: { code: 'MS', name: 'EgyptAir' },
      origin: CAIRO,
      destination: ISTANBUL,
      departureLocal: '2026-12-10T08:00+02:00',
      arrivalLocal: '2026-12-10T11:00+03:00',
      departureUtc: '2026-12-10T06:00:00.000Z',
      arrivalUtc: '2026-12-10T08:00:00.000Z',
      status: 'SCHEDULED',
      durationMinutes: 180,
    },
    {
      flightId: 'id-BA675',
      flightNumber: 'BA675',
      airline: { code: 'BA', name: 'British Airways' },
      origin: ISTANBUL,
      destination: HEATHROW,
      departureLocal: '2026-12-10T13:00+03:00',
      arrivalLocal: '2026-12-10T14:00+00:00',
      departureUtc: '2026-12-10T10:00:00.000Z',
      arrivalUtc: '2026-12-10T14:00:00.000Z',
      status: 'SCHEDULED',
      durationMinutes: 240,
    },
  ],
};

/** What the API answers for each sort key: the order is the API's, not the page's. */
const ORDER: Record<string, ReturnType<typeof flight>[]> = {
  PRICE: [BA155, MS777, MS779],
  DEPARTURE_TIME: [MS779, MS777, BA155],
  DURATION: [MS777, BA155, MS779],
  ARRIVAL_TIME: [MS779, MS777, BA155],
  STOPS: [MS777, BA155, MS779],
};

const FILTER_KEYS = ['maxTotal', 'departFrom', 'departTo', 'airlines', 'connections'];

function answerSearch(route: Route) {
  const query = new URL(route.request().url()).searchParams;
  if (query.get('origin') === query.get('destination')) {
    const message = 'Origin and destination must be different airports.';
    return route.fulfill({
      status: 400,
      json: {
        code: 'SAME_AIRPORT',
        message,
        fieldErrors: { destination: message },
        requestId: 'e2e',
      },
    });
  }
  const sort = query.get('sort') ?? 'PRICE';
  const filtered = FILTER_KEYS.filter((key) => key !== 'connections').some((key) => query.has(key));
  const base = filtered ? [] : (ORDER[sort] ?? ORDER.PRICE);
  const items = query.get('connections') === 'true' ? [CONNECTION, ...base] : base;
  return route.fulfill({
    json: {
      items,
      page: 1,
      pageSize: 20,
      total: items.length,
      hasNext: false,
      sort,
      filters: filtered ? { maxTotal: 1 } : {},
    },
  });
}

/** US-FS-07: two days, one with a best flight and one with none. */
function answerFlexible(route: Route) {
  const query = new URL(route.request().url()).searchParams;
  return route.fulfill({
    json: {
      days: [
        { date: '2026-12-10', best: MS777, total: 1 },
        { date: '2026-12-11', best: null, total: 0 },
      ],
      sort: query.get('sort') ?? 'PRICE',
      filters: {},
    },
  });
}

async function stubApi(page: Page) {
  await page.route('**/api/search/flights?**', answerSearch);
  await page.route('**/api/search/flexible?**', answerFlexible);
  await page.route('**/api/flights/airports/suggestions?**', (route) =>
    route.fulfill({
      json: [
        { code: 'CAI', name: 'Cairo International', city: 'Cairo', country: 'Egypt' },
        { code: 'LHR', name: 'Heathrow', city: 'London', country: 'United Kingdom' },
      ],
    }),
  );
}

async function fillAndSearch(page: Page, from: string, to: string) {
  await page.getByLabel('From', { exact: true }).fill(from);
  await page.getByLabel('To', { exact: true }).fill(to);
  await page.getByLabel('Departure date').fill('2026-12-10');
  await page.getByRole('button', { name: /^Travelers/ }).click();
  await page.getByLabel('Adults').fill('2');
  await page.getByRole('button', { name: 'Search flights' }).click();
}

/** On a phone the filters wait behind a button, so the flights come first. */
async function openFilters(page: Page) {
  const show = page.getByRole('button', { name: 'Show filters' });
  await expect(page.getByRole('form', { name: 'Refine your search' })).toBeVisible();
  if (await show.isVisible()) await show.click();
}

/** The flight numbers in the order the page shows them. */
const resultOrder = (page: Page) =>
  page
    .getByTestId('search-result')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label')?.split(',')[0]));

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test('NFR-COMP-01-T01 the traveler searches, gets results, changes the sort and the results reorder', async ({
  page,
}) => {
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');

  await expect(page.getByRole('status').filter({ hasText: 'flights' })).toHaveText('3 flights');
  await expect.poll(() => resultOrder(page)).toEqual(['BA155', 'MS777', 'MS779']);
  await expect(page.getByTestId('result-total').first()).toHaveText('EGP 24,000.00');
  await expect(page.getByTestId('result-seats').first()).toHaveText('100 seats available');

  await page.getByLabel('Sort by').selectOption('DEPARTURE_TIME');

  await expect.poll(() => resultOrder(page)).toEqual(['MS779', 'MS777', 'BA155']);
  await expect(page).toHaveURL(/sort=DEPARTURE_TIME/);
});

test('NFR-USAB-01-T01 a validation error is shown next to its field and announced with it', async ({
  page,
}) => {
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'CAI');

  const destination = page.getByLabel('To', { exact: true });
  await expect(destination).toHaveAttribute('aria-invalid', 'true');
  await expect(destination).toHaveAccessibleDescription(
    'Origin and destination must be different airports.',
  );
  await expect(page.locator('#destination-error')).toBeVisible();
});

test('NFR-USAB-01-T02 the search page, with results, has no detectable accessibility violations', async ({
  page,
}) => {
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');
  await expect(page.getByTestId('search-result')).toHaveCount(3);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('NFR-USAB-01-T03 the form can be filled and submitted with the keyboard alone', async ({
  page,
}) => {
  await page.goto('/search');
  await page.getByLabel('From', { exact: true }).focus();
  await page.keyboard.type('CAI');
  await page.keyboard.press('Tab');
  await page.keyboard.type('LHR');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Departure date')).toBeFocused();
  await page.getByLabel('Departure date').fill('2026-12-10');
  await page.keyboard.press('Enter');

  await expect(page.getByTestId('search-result')).toHaveCount(3);
});

test('NFR-COMP-01-T02 the page never scrolls sideways, at any tested width', async ({ page }) => {
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');
  await expect(page.getByTestId('search-result')).toHaveCount(3);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('US-FS-03-T11 filters that match nothing say so and offer to clear them', async ({ page }) => {
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');
  await expect(page.getByTestId('search-result')).toHaveCount(3);
  await openFilters(page);
  await page.getByLabel('Maximum total price (EGP)').fill('10');
  await page.getByRole('button', { name: 'Apply filters' }).click();

  await expect(page.getByText('No flights match these filters')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).first().click();

  await expect(page.getByTestId('search-result')).toHaveCount(3);
  await expect(page).not.toHaveURL(/maxTotal=/);
});

test('US-FS-03-T20 the sidebar sends the price limit, departure window and airlines to the API', async ({
  page,
}) => {
  const asked: URLSearchParams[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/search/flights?'))
      asked.push(new URL(request.url()).searchParams);
  });
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');
  const filters = page.getByRole('form', { name: 'Refine your search' });
  await openFilters(page);
  await expect(filters.getByRole('checkbox', { name: 'EgyptAir (MS)' })).toBeVisible();
  await expect(filters.getByRole('checkbox', { name: 'British Airways (BA)' })).toBeVisible();

  await filters.getByLabel('Maximum total price (EGP)').fill('30000');
  await filters.getByLabel('Departing from').fill('08:00');
  await filters.getByLabel('Departing until').fill('14:00');
  await filters.getByRole('checkbox', { name: 'EgyptAir (MS)' }).check();
  await filters.getByRole('button', { name: 'Apply filters' }).click();

  await expect(page).toHaveURL(/maxTotal=3000000/);
  await expect.poll(() => asked.at(-1)?.get('airlines')).toBe('MS');
  expect(asked.at(-1)?.get('departFrom')).toBe('08:00');
  expect(asked.at(-1)?.get('departTo')).toBe('14:00');
  // The chosen airline stays offered even when the filtered answer has no flights.
  await openFilters(page);
  await expect(filters.getByRole('checkbox', { name: /\(MS\)/ })).toBeChecked();
});

test('US-FS-01-T22 the results are headed by the route, the date and the party', async ({
  page,
}) => {
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cairo → London');
  await expect(page.getByText('Thu 10 Dec · 2 passengers · One way')).toBeVisible();
  const first = page.getByTestId('search-result').first();
  await expect(first).toContainText('Direct · 5 h');
  await expect(first.getByRole('link', { name: 'Book BA155' })).toBeVisible();
});

test('NFR-COMP-01-T03 the home page links to the search page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Search flights' }).click();
  await expect(page.getByRole('heading', { name: 'Search flights' })).toBeVisible();
});

test('US-FS-07-T11 the flexible dates link opens the search with flexible dates on, and keeps the route', async ({
  page,
}) => {
  await page.goto('/');
  const rail = page.getByRole('form', { name: 'Find a flight' });
  await rail.getByLabel('From').fill('CAI');
  await rail.getByLabel('To', { exact: true }).fill('LHR');
  await page.getByRole('link', { name: 'Search flights with flexible dates' }).click();

  await expect(page).toHaveURL(/\/search\?dates=flexible/);
  const form = page.getByRole('form', { name: 'Search flights' });
  await expect(form.getByLabel('From', { exact: true })).toHaveValue('CAI');
  await expect(form.getByLabel('To', { exact: true })).toHaveValue('LHR');
  await form.getByLabel('From date').fill('2026-12-10');
  await form.getByLabel('To date (max 7 days)').fill('2026-12-11');
  await form.getByRole('button', { name: 'Search flights' }).click();

  await expect(page.getByRole('heading', { name: 'Best fares by date' })).toBeVisible();
  // Only the page itself knows that word; the API would reject it.
  expect(new URL(page.url()).searchParams.has('dates')).toBe(false);
});

test('US-FS-07-T12 a day without flights offers the days around it', async ({ page }) => {
  await page.route('**/api/search/flights?**', (route) =>
    route.fulfill({
      json: {
        items: [],
        page: 1,
        pageSize: 20,
        total: 0,
        hasNext: false,
        sort: 'PRICE',
        filters: {},
      },
    }),
  );
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');
  await expect(page.getByText('No flights on this day')).toBeVisible();

  await page.getByRole('button', { name: 'Look at the days around it' }).click();
  const form = page.getByRole('form', { name: 'Search flights' });
  await expect(form.getByLabel('From date')).toHaveValue('2026-12-10');
  await expect(form.getByLabel('From', { exact: true })).toHaveValue('CAI');
  await expect(form.getByLabel('To', { exact: true })).toHaveValue('LHR');
});

test('US-FS-01-T31 before a search, a few painted places to start from fill in the form', async ({
  page,
}) => {
  await page.goto('/search');
  const places = page.getByRole('region', { name: 'Or start from a place John drew' });
  await expect(places.getByRole('listitem')).toHaveCount(4);
  await expect(
    places.getByRole('link', { name: 'All thirteen places from his sketchbook' }),
  ).toHaveAttribute('href', '/destinations');

  await places.getByRole('link', { name: /See flights to Paris/ }).click();
  const form = page.getByRole('form', { name: 'Search flights' });
  await expect(form.getByLabel('From', { exact: true })).toHaveValue('CAI');
  await expect(form.getByLabel('To', { exact: true })).toHaveValue('CDG');
  await fillAndSearch(page, 'CAI', 'LHR');
  await expect(page.getByTestId('search-result').first()).toBeVisible();
  await expect(places).toBeHidden();
});

test('US-FS-07-T10 flexible dates show the best flight on each day, and empty days say so', async ({
  page,
}) => {
  await page.goto('/search');
  await page.getByRole('button', { name: 'Flexible dates ±' }).click();
  await page.getByLabel('From', { exact: true }).fill('CAI');
  await page.getByLabel('To', { exact: true }).fill('LHR');
  await page.getByLabel('From date').fill('2026-12-10');
  await page.getByLabel('To date (max 7 days)').fill('2026-12-11');
  await page.getByRole('button', { name: 'Search flights' }).click();

  await expect(page).toHaveURL(/dateFrom=2026-12-10/);
  await expect(page.getByRole('heading', { name: 'Best fares by date' })).toBeVisible();
  await expect(
    page.getByText('Thu 10 Dec – Fri 11 Dec · 1 passenger · Flexible dates'),
  ).toBeVisible();
  await expect(page.getByTestId('search-result')).toHaveCount(1);
  await expect(page.getByText('No flights on this day.')).toBeVisible();
});

test('US-FS-03-T21 a filter the API rejects is explained beside its field, ready to correct', async ({
  page,
}) => {
  const message = 'maxTotal must be a whole number of minor units.';
  await page.route('**/api/search/flights?**', (route) =>
    route.request().url().includes('maxTotal=')
      ? route.fulfill({
          status: 400,
          json: {
            code: 'VALIDATION_ERROR',
            message,
            fieldErrors: { maxTotal: message },
            requestId: 'e2e',
          },
        })
      : answerSearch(route),
  );
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');
  await openFilters(page);
  await page.getByLabel('Maximum total price (EGP)').fill('cheap');
  await page.getByRole('button', { name: 'Apply filters' }).click();

  await expect(page.getByLabel('Maximum total price (EGP)')).toHaveAccessibleDescription(
    new RegExp(message),
  );
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByTestId('search-result')).toHaveCount(3);
});

test('US-FS-03-T22 on a phone the flights come first and the filters open on request', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');
  const price = page.getByLabel('Maximum total price (EGP)');
  await expect(page.getByTestId('search-result')).toHaveCount(3);
  await expect(price).toBeHidden();

  await page.getByRole('button', { name: 'Show filters' }).click();
  await price.fill('10');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  // Applying closes them again, and the button says how many are on.
  await expect(page.getByText('No flights match these filters')).toBeVisible();
  await expect(price).toBeHidden();
  await expect(page.getByRole('button', { name: 'Show filters' })).toContainText('1 on');
});

test('US-FS-08-T15 the sidebar can include one-stop connections, shown with their legs and layover', async ({
  page,
}) => {
  await page.goto('/search');
  await fillAndSearch(page, 'CAI', 'LHR');
  await expect(page.getByTestId('search-result')).toHaveCount(3);

  const filters = page.getByRole('form', { name: 'Refine your search' });
  await openFilters(page);
  await filters.getByRole('checkbox', { name: 'Include one-stop connections' }).check();
  await filters.getByRole('button', { name: 'Apply filters' }).click();

  await expect(page).toHaveURL(/connections=true/);
  await expect(page.getByTestId('search-result')).toHaveCount(4);
  const connection = page.getByTestId('search-result').first();
  await expect(connection).toContainText('1 stop · 8 h');
  await expect(connection).toContainText('Layover in IST for 2 h');
  await expect(connection.getByRole('link', { name: 'Book MS701 + BA675' })).toHaveAttribute(
    'href',
    /connectionFlightId=id-BA675/,
  );
});
