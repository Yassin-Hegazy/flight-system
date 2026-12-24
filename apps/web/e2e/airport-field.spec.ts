import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { stubAirports } from './airports';

/**
 * The one field that asks for a place, on the landing page, over the results, on the destinations
 * page and on the flight status page. People type a city; the airport's code is the site's business.
 */

const EMPTY = {
  items: [],
  page: 1,
  pageSize: 20,
  total: 0,
  hasNext: false,
  sort: 'PRICE',
  filters: {},
};

test.beforeEach(async ({ page }) => {
  await stubAirports(page);
  await page.route('**/api/users/me', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHENTICATED', message: 'Sign in.' } }),
  );
  await page.route('**/api/search/flights?**', (route) => route.fulfill({ json: EMPTY }));
  await page.route('**/api/flights?**', (route) => route.fulfill({ json: [] }));
});

const form = (page: Page) => page.getByRole('form', { name: 'Search flights' });
const from = (page: Page) => form(page).getByLabel('From', { exact: true });
const to = (page: Page) => form(page).getByLabel('To', { exact: true });
const options = (page: Page) => page.getByRole('listbox').getByRole('option');
const search = (page: Page) => form(page).getByRole('button', { name: 'Search flights' }).click();

test('US-FL-03-T20 typing a city lists its airports by name, and choosing one writes the city', async ({
  page,
}) => {
  await page.goto('/search');
  await to(page).fill('par');

  await expect(options(page)).toHaveCount(2);
  await expect(options(page).first()).toContainText('Paris, France');
  await expect(options(page).first()).toContainText('Charles de Gaulle Airport');
  await expect(options(page).first()).toContainText('CDG');
  await options(page).first().click();

  await expect(to(page)).toHaveValue('Paris (CDG)');
  await expect(page.getByRole('listbox')).toBeHidden();
});

test('US-FL-03-T21 a city typed and searched without choosing takes its busiest airport', async ({
  page,
}) => {
  await page.goto('/search');
  await from(page).fill('cairo');
  await form(page).getByLabel('Departure date').fill('2026-12-26');
  await to(page).fill('London');
  await to(page).press('Enter');

  await expect(page).toHaveURL(/origin=CAI&destination=LHR&date=2026-12-26/);
  await expect(from(page)).toHaveValue('Cairo (CAI)');
  await expect(to(page)).toHaveValue('London (LHR)');
});

test('US-FL-03-T22 leaving the field shows which airport was understood', async ({ page }) => {
  await page.goto('/search');
  for (const [typed, shown] of [
    ['london', 'London (LHR)'],
    ['sao paulo', 'São Paulo (GRU)'],
    ['lgw', 'London (LGW)'],
    ['heathrow', 'London (LHR)'],
  ]) {
    await to(page).fill(typed);
    await to(page).press('Tab');
    await expect(to(page)).toHaveValue(shown);
  }
});

test('US-FL-03-T23 a text that fits several places, or none, is never guessed', async ({
  page,
}) => {
  await page.goto('/search');
  await from(page).fill('Cairo');
  // San Diego's code is SAN, but "San" is also how San Francisco begins.
  await to(page).fill('San');
  await search(page);
  await expect(to(page)).toHaveAccessibleDescription(
    '“San” fits more than one place. Choose yours from the list.',
  );
  await expect(to(page)).toBeFocused();
  await expect(options(page)).toHaveCount(2);

  await to(page).fill('Pariss');
  await expect(page.getByText('No airport found for “Pariss”.')).toBeVisible();
  await search(page);
  await expect(page.getByText('No airport found for “Pariss”.')).toBeHidden();
  await expect(to(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(to(page)).toHaveAccessibleDescription(
    'We cannot find “Pariss”. Check the spelling, or try a bigger city nearby.',
  );
  await expect(page).toHaveURL(/\/search$/);
});

test('US-FL-03-T24 a search without a place or a day says what is missing', async ({ page }) => {
  await page.goto('/search');
  await search(page);
  await expect(from(page)).toHaveAccessibleDescription('Choose where you are flying from.');
  await expect(to(page)).toHaveAccessibleDescription('Choose where you are flying to.');
  await expect(from(page)).toBeFocused();

  await from(page).fill('Cairo');
  await to(page).fill('Paris');
  await search(page);
  const date = form(page).getByLabel('Departure date');
  await expect(date).toHaveAccessibleDescription('Choose a departure date.');
  await expect(date).toBeFocused();
  await expect(from(page)).not.toHaveAttribute('aria-invalid');
});

test('NFR-USAB-01-T21 the list of airports works with the keyboard alone', async ({ page }) => {
  await page.goto('/search');
  await to(page).focus();
  await page.keyboard.type('london');
  await expect(options(page)).toHaveCount(3);
  await expect(to(page)).toHaveAttribute('aria-expanded', 'true');

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(options(page).nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(to(page)).toHaveAttribute(
    'aria-activedescendant',
    (await options(page).nth(1).getAttribute('id')) ?? 'none',
  );
  await page.keyboard.press('Enter');
  await expect(to(page)).toHaveValue('London (LGW)');
  await expect(page).toHaveURL(/\/search$/);

  // Escape closes the list and leaves the text; typing again replaces the whole answer.
  await to(page).blur();
  await to(page).focus();
  await page.keyboard.type('par');
  await expect(options(page)).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(to(page)).toHaveValue('par');
});

test('US-FL-03-T25 the destinations and status pages take a city too', async ({ page }) => {
  await page.goto('/destinations');
  const another = page.getByRole('form', { name: 'Another city' });
  await another.getByLabel('City or airport').fill('nairo');
  await options(page).first().click();
  await another.getByRole('button', { name: 'See flights' }).click();
  await expect(page).toHaveURL(/\/search\?destination=NBO$/);
  await expect(to(page)).toHaveValue('Nairobi (NBO)');

  await page.goto('/status');
  const status = page.getByRole('form', { name: 'Flight status' });
  await status.getByLabel('From').fill('Cairo');
  await status.getByLabel('To', { exact: true }).fill('Dubai');
  await status.getByLabel('Day').fill('2026-12-26');
  await status.getByRole('button', { name: 'Show flights' }).click();
  await expect(page).toHaveURL(/\/status\?origin=CAI&destination=DXB&date=2026-12-26$/);
});

test('US-FL-03-T26 the landing page takes a city, and swapping keeps both names', async ({
  page,
}) => {
  await page.goto('/');
  const rail = page.getByRole('form', { name: 'Find a flight' });
  await rail.getByLabel('From').fill('Cairo');
  await rail.getByLabel('To', { exact: true }).fill('Paris');
  await page.getByRole('button', { name: 'Swap origin and destination' }).click();
  await expect(rail.getByLabel('From')).toHaveValue('Paris (CDG)');
  await expect(rail.getByLabel('To', { exact: true })).toHaveValue('Cairo (CAI)');

  await rail.getByLabel('Depart').fill('2026-12-26');
  await rail.getByRole('button', { name: /search flights/i }).click();
  await expect(page).toHaveURL(/\/search\?origin=CDG&destination=CAI&date=2026-12-26/);
});

test('US-FL-03-T27 the open list stays inside the screen and has no accessibility violations', async ({
  page,
}) => {
  await page.goto('/search');
  await to(page).fill('london');
  await expect(options(page)).toHaveCount(3);

  const box = await page.getByRole('listbox').boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('US-FL-03-T29 a city typed before the page is ready is kept and understood', async ({
  page,
}) => {
  // The scripts wait until the city is typed, as on a slow phone.
  let release = () => {};
  const typed = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/_next/static/**/*.js', async (route) => {
    await typed;
    await route.continue();
  });
  await page.goto('/destinations', { waitUntil: 'commit' });
  const field = page.getByLabel('City or airport');
  await field.focus();
  await page.keyboard.type('nairobi');
  release();
  // React marks an element once it listens to it.
  await expect
    .poll(() =>
      field.evaluate((node) => Object.keys(node).some((key) => key.startsWith('__react'))),
    )
    .toBe(true);
  await expect(field).toHaveValue('nairobi');
  await page.keyboard.press('Tab');
  await expect(field).toHaveValue('Nairobi (NBO)');
});

test('US-FL-03-T28 when the airports cannot be looked up, a code still works', async ({ page }) => {
  await page.route('**/api/flights/airports/suggestions?**', (route) => route.abort());
  await page.goto('/search');
  await from(page).fill('cai');
  await to(page).fill('lhr');
  await form(page).getByLabel('Departure date').fill('2026-12-26');
  await search(page);
  await expect(page).toHaveURL(/origin=CAI&destination=LHR/);
});
