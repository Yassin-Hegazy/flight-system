import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Flight status: every flight on a route on one day, whatever its status (GET /flights), unlike the
 * search, which only offers what can still be booked. The API is stubbed at the network layer.
 */

const place = (code: string, city: string) => ({
  code,
  name: `${city} Airport`,
  city,
  timezone: 'UTC',
});
const flight = (id: string, number: string, time: string, status: string, more: object = {}) => ({
  id,
  flightNumber: number,
  airline: { code: 'MS', name: 'EgyptAir' },
  origin: place('CAI', 'Cairo'),
  destination: place('LHR', 'London'),
  scheduledDepartureLocal: `2026-12-26T${time}+02:00`,
  scheduledArrivalLocal: '2026-12-26T23:10+00:00',
  durationMinutes: 310,
  status,
  fares: {},
  ...more,
});

async function stub(page: Page, answer: { status?: number; json: unknown }) {
  const asked: string[] = [];
  await page.route('**/api/users/me', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHENTICATED', message: 'Sign in.' } }),
  );
  await page.route('**/api/flights/airports/suggestions?**', (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/flights?**', (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill(answer);
  });
  return asked;
}

const DAY = '/status?origin=CAI&destination=LHR&date=2026-12-26';
const FLIGHTS = [
  flight('f-1', 'MS777', '09:00', 'DEPARTED'),
  flight('f-2', 'MS779', '14:30', 'DELAYED', {
    estimatedDepartureLocal: '2026-12-26T16:05+02:00',
  }),
  flight('f-3', 'MS781', '19:45', 'CANCELLED'),
];

test('US-FL-02-T23 the status page lists every flight on a route that day, with its status in words', async ({
  page,
}) => {
  const asked = await stub(page, { json: FLIGHTS });
  await page.goto('/status');
  await page.getByLabel('From').fill('cai');
  await page.getByLabel('To', { exact: true }).fill('lhr');
  await page.getByLabel('Day').fill('2026-12-26');
  await page.getByRole('button', { name: 'Show flights' }).click();

  await expect(page).toHaveURL(DAY);
  await expect(page.getByRole('heading', { name: 'Cairo to London' })).toBeVisible();
  const rows = page.getByRole('list', { name: 'Flights' }).getByRole('listitem');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Departed');
  await expect(rows.nth(1)).toContainText('Delayed');
  await expect(rows.nth(1)).toContainText('16:05');
  await expect(rows.nth(1)).toContainText('Scheduled 14:30');
  await expect(rows.nth(2)).toContainText('Cancelled');
  expect(asked).toEqual(['?origin=CAI&destination=LHR&date=2026-12-26']);
  await expect(rows.nth(1).getByRole('link', { name: 'Open flight MS779' })).toHaveAttribute(
    'href',
    '/flights/f-2',
  );
});

test('US-FL-02-T24 the status page opens on today, and asks nothing before a route is given', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-26T10:00:00'));
  const asked = await stub(page, { json: [] });
  await page.goto('/status');
  await expect(page.getByLabel('Day')).toHaveValue('2026-12-26');
  await page.getByRole('button', { name: 'Show flights' }).click();
  await expect(page.getByText('Type a city or an airport code.')).toHaveCount(2);
  expect(asked).toEqual([]);
});

test('US-FL-02-T25 a day without flights says so', async ({ page }) => {
  await stub(page, { json: [] });
  await page.goto(DAY);
  await expect(
    page.getByRole('main').getByText('No flights on this route that day.'),
  ).toBeVisible();
});

test('US-FL-02-T27 before a route is chosen, the status page says what each status means', async ({
  page,
}) => {
  await stub(page, { json: FLIGHTS });
  await page.goto('/status');
  const meanings = page.getByRole('region', { name: 'What the words mean' });
  for (const word of ['Scheduled', 'Delayed', 'Boarding', 'Departed', 'Arrived', 'Cancelled']) {
    await expect(meanings.getByText(word, { exact: true })).toBeVisible();
  }
  await page.goto(DAY);
  await expect(page.getByRole('list', { name: 'Flights' })).toBeVisible();
  await expect(meanings).toBeHidden();
});

test('US-FL-02-T26 a route the API rejects is explained in its words', async ({ page }) => {
  const message = 'Origin and destination must be different airports.';
  await stub(page, { status: 400, json: { code: 'SAME_AIRPORT', message, requestId: 'e2e' } });
  await page.goto('/status?origin=CAI&destination=CAI&date=2026-12-26');
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(message);
});

test('NFR-USAB-01-T13 the status page, with flights, has no accessibility violations and never scrolls sideways', async ({
  page,
}) => {
  await stub(page, { json: FLIGHTS });
  await page.goto(DAY);
  await expect(page.getByRole('list', { name: 'Flights' })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
