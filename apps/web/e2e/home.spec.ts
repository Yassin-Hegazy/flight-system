import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * The landing page from the traveler's side: the hero, the search rail and the hand-off to
 * /search. The API is stubbed at the network layer, as in search.spec.ts; the page is only checked
 * for what it asks and where it goes.
 */

async function stubApi(page: Page) {
  await page.route('**/api/flights/airports/suggestions?**', (route) =>
    route.fulfill({
      json: [
        { code: 'CAI', name: 'Cairo International', city: 'Cairo', country: 'Egypt' },
        { code: 'LHR', name: 'Heathrow', city: 'London', country: 'United Kingdom' },
      ],
    }),
  );
  const empty = { items: [], page: 1, pageSize: 20, total: 0, hasNext: false, sort: 'PRICE' };
  await page.route('**/api/search/flights?**', (route) =>
    route.fulfill({ json: { ...empty, filters: {} } }),
  );
  await page.route('**/api/search/round-trip?**', (route) =>
    route.fulfill({
      json: { outbound: { ...empty, filters: {} }, inbound: { ...empty, filters: {} } },
    }),
  );
}

const rail = (page: Page) => page.getByRole('form', { name: 'Find a flight' });

test.beforeEach(async ({ page }) => {
  await stubApi(page);
  await page.goto('/');
});

test('US-FS-01-T19 a one-way search from the landing page opens the results for that trip', async ({
  page,
}) => {
  await page.getByRole('radio', { name: 'One way' }).click();
  await rail(page).getByLabel('From').fill('CAI');
  await rail(page).getByLabel('To', { exact: true }).fill('LHR');
  await rail(page).getByLabel('Depart').fill('2026-12-10');
  await rail(page)
    .getByRole('button', { name: /search flights/i })
    .click();

  await expect(page).toHaveURL(/\/search\?/);
  const query = new URL(page.url()).searchParams;
  expect(Object.fromEntries(query)).toEqual({
    origin: 'CAI',
    destination: 'LHR',
    date: '2026-12-10',
    adults: '1',
    children: '0',
    infants: '0',
    cabin: 'ECONOMY',
  });
  await expect(page.getByRole('form', { name: 'Search flights' })).toBeVisible();
});

test('US-FS-02-T16 a round trip from the landing page carries the return date', async ({
  page,
}) => {
  await expect(page.getByRole('radio', { name: 'Round trip' })).toBeChecked();
  await rail(page).getByLabel('From').fill('CAI');
  await rail(page).getByLabel('To', { exact: true }).fill('LHR');
  await rail(page).getByLabel('Depart').fill('2026-12-10');
  await rail(page).getByLabel('Return').fill('2026-12-17');
  await rail(page)
    .getByRole('button', { name: /search flights/i })
    .click();

  await expect(page).toHaveURL(/returnDate=2026-12-17/);
  await expect(page.getByRole('heading', { name: 'Outbound' })).toBeVisible();
});

test('US-FS-01-T20 the party and cabin chosen on the landing page are sent with the search', async ({
  page,
}) => {
  await page.getByRole('radio', { name: 'One way' }).click();
  await rail(page).getByLabel('From').fill('CAI');
  await rail(page).getByLabel('To', { exact: true }).fill('LHR');
  await rail(page).getByLabel('Depart').fill('2026-12-10');
  await rail(page)
    .getByRole('button', { name: /Travelers/ })
    .click();
  await page.getByRole('button', { name: 'More adults' }).click();
  await page.getByRole('button', { name: 'More children' }).click();
  await page.getByLabel('Cabin', { exact: true }).selectOption('BUSINESS');
  await page.keyboard.press('Escape');
  await rail(page)
    .getByRole('button', { name: /search flights/i })
    .click();

  await expect(page).toHaveURL(/adults=2&children=1&infants=0&cabin=BUSINESS/);
});

test('US-FS-01-T21 a search with nothing filled in stays on the page and says what is missing', async ({
  page,
}) => {
  await rail(page)
    .getByRole('button', { name: /search flights/i })
    .click();

  await expect(page).toHaveURL(/\/$/);
  const from = rail(page).getByLabel('From');
  await expect(from).toHaveAttribute('aria-invalid', 'true');
  await expect(from).toHaveAccessibleDescription('Choose where you are flying from.');
  await expect(from).toBeFocused();
});

test('US-FS-01-T22 the swap button exchanges origin and destination', async ({ page }) => {
  await rail(page).getByLabel('From').fill('CAI');
  await rail(page).getByLabel('To', { exact: true }).fill('LHR');
  await page.getByRole('button', { name: 'Swap origin and destination' }).click();

  await expect(rail(page).getByLabel('From')).toHaveValue('LHR');
  await expect(rail(page).getByLabel('To', { exact: true })).toHaveValue('CAI');
});

test('US-FS-06-T16 typing in From on the landing page offers matching airports', async ({
  page,
}) => {
  await rail(page).getByLabel('From').fill('ca');

  await expect(page.locator('#rail-origin-options option[value="CAI"]')).toBeAttached();
});

/** The places of the walk: the pins in the picture, and the same places as buttons. */
const places = (page: Page) => page.getByRole('region', { name: 'Where aeron flies' });
/** Ready means the walk is drawn, or its still pictures are shown where it cannot be. */
const walkReady = (page: Page) =>
  expect(places(page)).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
const place = (page: Page, name: string) => places(page).getByRole('button', { name, exact: true });
const PLACES = [
  'Giza, Egypt',
  'Rome, Italy',
  'Paris, France',
  'Beijing, China',
  'Tokyo, Japan',
  'Los Angeles, USA',
  'London, England',
  'Pisa, Italy',
  'Agra, India',
  'Dubai, UAE',
  'New York, USA',
  'San Francisco, USA',
  'Sydney, Australia',
];

test('NFR-COMP-01-T04 the view from the top shows every place he has been', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await walkReady(page);
  await page.locator('#destinations').evaluate((spot) => spot.scrollIntoView());

  await expect(page.getByRole('heading', { name: 'Look how far John went.' })).toBeVisible();
  await expect(
    places(page)
      .getByRole('link', { name: 'See flights to Paris, France: Eiffel Tower' })
      .getByText('Eiffel Tower'),
  ).toBeVisible();
});

test('US-FS-01-T41 on a phone the names leave the places in sight', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await walkReady(page);
  await page.locator('#destinations').evaluate((spot) => spot.scrollIntoView());
  const tags = places(page).getByRole('link', { name: /^See flights to .+: / });
  await expect(tags).toHaveCount(PLACES.length);
  // Without 3D they are a plain list beside the picture.
  if (await page.locator('section[data-state="still"]').count()) return;

  const open = tags.and(page.locator('[data-open="true"]'));
  expect(await open.count()).toBeLessThanOrEqual(2);
  // Every one of them can still be pressed.
  for (const tag of await tags.all()) await expect(tag.locator('> span').last()).toBeInViewport();
});

test('US-FS-01-T23 the walk offers thirteen places, starting at home, with one chosen', async ({
  page,
}) => {
  await walkReady(page);
  await expect(places(page).getByRole('button', { name: /, / })).toHaveCount(PLACES.length);
  for (const name of PLACES) await expect(place(page, name)).toBeAttached();
  await expect(places(page).locator('[aria-current="true"]')).toHaveCount(1);
  await expect(place(page, 'Giza, Egypt')).toHaveAttribute('aria-current', 'true');
  await expect(places(page).getByRole('status')).toHaveText('Now showing Giza, Egypt');
});

test('US-FS-01-T24 choosing a place shows it from the top and opens its flights from there', async ({
  page,
}) => {
  await walkReady(page);
  await place(page, 'Giza, Egypt').focus();
  await expect(place(page, 'Paris, France')).toBeInViewport();
  await place(page, 'Paris, France').click();

  await expect(place(page, 'Paris, France')).toHaveAttribute('aria-current', 'true');
  await expect(places(page).getByRole('status')).toHaveText('Now showing Paris, France');
  await expect(page.getByRole('heading', { name: 'Look how far John went.' })).toBeVisible();
  const link = places(page).getByRole('link', { name: 'See flights to Paris', exact: true });
  await expect(link).toHaveAttribute('href', '/search?origin=CAI&destination=CDG');
  await link.click();
  await expect(page).toHaveURL(/\/search\?origin=CAI&destination=CDG$/);
});

test('US-FS-01-T25 the walk ends in the sky with the words and a way to book', async ({ page }) => {
  await walkReady(page);
  await page.evaluate(() => {
    const walk = document.querySelector<HTMLElement>('[data-state]');
    if (walk) window.scrollTo({ top: walk.offsetHeight - window.innerHeight, behavior: 'instant' });
  });

  await expect(page.getByRole('heading', { name: 'Aeron makes dreams come true.' })).toBeVisible();
  // The brush has the strokes of the same words.
  const strokes = (await (await page.request.get('/walk/motto.json')).json()) as object;
  expect(Object.keys(strokes)).toEqual(['Aeron', 'makes', 'dreams', 'come', 'true.']);
  await page.getByRole('link', { name: 'Book a ticket', exact: true }).click();
  await expect(rail(page)).toBeInViewport();
});

test('US-FS-01-T33 the red buttons of the walk are strokes of its brush, lettered like its sky', async ({
  page,
}) => {
  await walkReady(page);
  const painted = await page.request.get('/walk/stroke.webp');
  expect(painted.ok()).toBe(true);
  // Out of sight until the story gets there, so they are found by their words and not by their role.
  for (const words of ['Plan my trip', 'Book a ticket', 'See flights to Giza']) {
    const button = page.locator('a[href]:not([aria-hidden] a)', { hasText: words }).first();
    await expect(button).toHaveCSS('background-image', /stroke\.webp/);
    await expect(button).toHaveCSS('font-family', /Damion/);
    // The words can be read before the paint has arrived: the same red lies under them.
    await expect(button).toHaveCSS('background-image', /rgb\(216, 40, 31\)/);
  }
});

test('US-FS-01-T34 a place in the picture opens its flights when it is clicked', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await walkReady(page);
  await page.locator('#destinations').evaluate((spot) => spot.scrollIntoView());

  const pin = places(page).getByRole('link', {
    name: 'See flights to Paris, France: Eiffel Tower',
  });
  await expect(pin.getByText('Eiffel Tower')).toBeVisible();
  // A real press of the mouse: it fails if anything lies over the picture and catches it.
  await pin.getByText('Eiffel Tower').click({ timeout: 10_000 });
  await expect(page).toHaveURL(/\/search\?origin=CAI&destination=CDG$/);
});

test('US-FS-01-T36 the name of a place opens that place, also where a nearer one lies over it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await walkReady(page);
  await page.locator('#destinations').evaluate((spot) => spot.scrollIntoView());
  const tags = places(page).getByRole('link', { name: /^See flights to .+: / });
  await expect(tags).toHaveCount(PLACES.length);

  const caught = await tags.evaluateAll((links) =>
    links.flatMap((link) => {
      const { x, y, width, height } = (link.lastElementChild ?? link).getBoundingClientRect();
      const under = document.elementFromPoint(x + width / 2, y + height / 2)?.closest('a');
      return under === link ? [] : [`${link.ariaLabel}, not ${under?.ariaLabel}`];
    }),
  );
  expect(caught).toEqual([]);
});

test('US-FS-01-T35 the walk tells the story of John, and never calls him you', async ({ page }) => {
  await walkReady(page);
  const walk = page.locator('section[aria-labelledby="hero-title"]');
  // Each line is out of sight until the story gets there.
  for (const line of [
    'Every journey starts with a dream.',
    'His name is John. He drew the whole world.',
    'Then, one day, John just went.',
    'Look how far John went.',
    'Every dream he drew became a place he traveled to with Aeron.',
  ])
    await expect(walk.getByText(line, { exact: true })).toBeAttached();
  await expect(page.getByText('Not sure of the day? John never knew it either.')).toBeVisible();
  for (const heading of await walk.locator('h1, h2').allTextContents())
    expect(heading).not.toMatch(/\byou\b/i);
});

test('US-FS-01-T26 with reduced motion a chosen place is there at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await walkReady(page);
  await place(page, 'Giza, Egypt').focus();
  await place(page, 'Los Angeles, USA').click();

  await expect(place(page, 'Los Angeles, USA')).toHaveAttribute('aria-current', 'true');
  const first = await page.evaluate(() => window.scrollY);
  expect(first).toBeGreaterThan(0);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY)).toBe(first);
});

test('US-FS-01-T27 the places can be chosen from the keyboard', async ({ page }) => {
  await walkReady(page);
  await place(page, 'Giza, Egypt').focus();
  await page.keyboard.press('ArrowRight');
  await expect(place(page, 'Rome, Italy')).toHaveAttribute('aria-current', 'true');
  await expect(place(page, 'Rome, Italy')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(place(page, 'Sydney, Australia')).toHaveAttribute('aria-current', 'true');
  await places(page).getByRole('button', { name: 'Previous destination' }).click();
  await expect(place(page, 'San Francisco, USA')).toHaveAttribute('aria-current', 'true');
  await places(page).getByRole('button', { name: 'Next destination' }).click();
  await expect(place(page, 'Sydney, Australia')).toHaveAttribute('aria-current', 'true');
});

test('US-FS-01-T28 every place is searched from Cairo, and home itself fills in only where to', async ({
  page,
}) => {
  await walkReady(page);
  const link = (city: string) =>
    places(page).getByRole('link', { name: `See flights to ${city}`, exact: true });
  await place(page, 'Giza, Egypt').focus();
  await expect(link('Giza')).toHaveAttribute('href', '/search?destination=CAI');
  await place(page, 'New York, USA').click();
  await expect(link('New York')).toHaveAttribute('href', '/search?origin=CAI&destination=JFK');
  await place(page, 'Tokyo, Japan').click();
  await expect(link('Tokyo')).toHaveAttribute('href', '/search?origin=CAI&destination=HND');
});

test('US-FS-01-T29 the search is one press away from the first screen', async ({ page }) => {
  await page.getByRole('link', { name: 'Skip to search' }).click();
  await expect(rail(page)).toBeInViewport();
});

test('NFR-COMP-01-T09 where 3D cannot be drawn the walk is told in still pictures', async ({
  page,
}) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await walkReady(page);
  await expect(page.locator('[data-state="still"] img').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await place(page, 'Giza, Egypt').focus();
  await place(page, 'Rome, Italy').click();
  await expect(
    places(page).getByRole('link', { name: 'See flights to Rome, Italy: Colosseum' }),
  ).toBeVisible();
});

test('NFR-USAB-01-T04 the landing page has no detectable accessibility violations', async ({
  page,
}) => {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('NFR-COMP-01-T05 the landing page never scrolls sideways, at any tested width', async ({
  page,
}) => {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
