import { expect, type Locator, type Page, test } from '@playwright/test';

/**
 * After the walk, the site is his sketchbook (docs/BRAND.md): drawn page tops beside the words, and
 * a hand that draws the footer and the places. The drawing is never in the way of a link, and the
 * finished picture is there whenever the hand cannot or should not draw. The API is stubbed.
 */

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/users/me', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHENTICATED', message: 'Sign in.' } }),
  );
});

/** A picture the hand draws; `data-drawn` says how far it is: wait, queued, drawing or done. */
const footerDrawing = (page: Page) => page.getByRole('contentinfo').locator('[data-drawn]');
const hand = (page: Page) => page.getByTestId('drawing-hand');
/** Goes to the end of the page, also if the page still grows, until the footer is in this state. */
const reachFooter = (page: Page, state: 'drawing' | 'done') =>
  expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(footerDrawing(page)).toHaveAttribute('data-drawn', state, { timeout: 700 });
  }).toPass({ timeout: 10_000 });

async function overlap(a: Locator, b: Locator): Promise<number> {
  const [p, q] = await Promise.all([a.boundingBox(), b.boundingBox()]);
  if (!p || !q) throw new Error('Not on the page.');
  const wide = Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x);
  const high = Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y);
  return Math.max(0, wide) * Math.max(0, high);
}

for (const path of ['/search', '/destinations', '/status', '/sign-in', '/nowhere']) {
  test(`NFR-COMP-01-T13 ${path} has its drawn sky beside the title, never behind it`, async ({
    page,
  }) => {
    await page.goto(path);
    const title = page.getByRole('heading', { level: 1 });
    // While a page streams in, a second, hidden copy waits outside main.
    const sky = page.getByRole('main').getByTestId('sky');
    await expect(sky).toBeVisible();
    await expect(title).toHaveCSS('color', 'rgb(29, 33, 66)');

    const narrow = (page.viewportSize()?.width ?? 0) < 1024;
    for (const width of narrow ? [375, 768] : [1024, 1440, 2500]) {
      await page.setViewportSize({ width, height: 900 });
      // Again if the loading page was just swapped for the real one; an overlap would stay.
      await expect(async () => {
        expect(await overlap(title, sky), `at ${width} px`).toBe(0);
      }).toPass({ timeout: 5_000 });
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sideways, `at ${width} px`).toBeLessThanOrEqual(0);
    }
  });
}

test('NFR-COMP-01-T14 his hand draws the footer once, and its links work meanwhile', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto('/status');
  const drawing = footerDrawing(page);
  await reachFooter(page, 'drawing');
  await expect(hand(page)).toBeVisible();

  const link = page.getByRole('navigation', { name: 'Footer' }).getByRole('link', {
    name: 'Destinations',
  });
  await expect(link).toBeVisible();
  await link.click({ trial: true });

  await expect(drawing).toHaveAttribute('data-drawn', 'done', { timeout: 40_000 });
  await expect(hand(page)).toHaveCount(0);
  await expect(drawing.locator('img')).toHaveCSS('opacity', '1');

  // Once a visit: the next page has the finished picture.
  await link.click();
  await expect(page).toHaveURL(/\/destinations$/);
  await expect(footerDrawing(page)).toHaveAttribute('data-drawn', 'done');
});

test('NFR-COMP-01-T17 a footer pushed away by what loads is drawn when it is reached', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const airport = (code: string, city: string) => ({
    code,
    name: `${city} International`,
    city,
    country: 'Egypt',
    timezone: 'UTC',
  });
  const flights = Array.from({ length: 12 }, (_, i) => ({
    id: `f-${i}`,
    flightNumber: `MS${700 + i}`,
    airline: { code: 'MS', name: 'EgyptAir' },
    origin: airport('CAI', 'Cairo'),
    destination: airport('CDG', 'Paris'),
    scheduledDepartureUtc: '2027-01-10T07:00:00.000Z',
    scheduledArrivalUtc: '2027-01-10T12:00:00.000Z',
    scheduledDepartureLocal: '2027-01-10T09:00+02:00',
    scheduledArrivalLocal: '2027-01-10T13:00+01:00',
    durationMinutes: 300,
    status: 'SCHEDULED',
    fares: {},
  }));
  let answer = () => {};
  const asked = new Promise<void>((resolve) => (answer = resolve));
  await page.route(/\/api\/flights\?/, async (route) => {
    await asked;
    await route.fulfill({ json: flights });
  });

  // While the flights are on their way the page is short: the footer is in view and he starts.
  await page.setViewportSize({ width: 1280, height: 1300 });
  await page.goto('/status?origin=CAI&destination=CDG&date=2027-01-10');
  // Pages keep their footer below the screen (NFR-COMP-01-T32); without that rule it can still happen.
  await page.addStyleTag({ content: 'main { min-height: 0 !important }' });
  const drawing = footerDrawing(page);
  await expect(drawing).toHaveAttribute('data-drawn', 'drawing');

  answer();
  await expect(page.getByText('MS711')).toBeAttached();
  await expect(drawing).not.toBeInViewport();
  await expect(drawing).toHaveAttribute('data-drawn', 'ready');

  await reachFooter(page, 'drawing');
  await expect(hand(page)).toBeVisible();
});

test('NFR-COMP-01-T15 with reduced motion the finished drawings are simply there', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/destinations');
  const drawings = page.locator('[data-drawn]');
  await expect(drawings).toHaveCount(14);
  for (const drawing of await drawings.all()) {
    await expect(drawing).toHaveAttribute('data-drawn', 'done');
    await expect(drawing.locator('img')).toHaveCSS('opacity', '1');
  }
  await expect(hand(page)).toHaveCount(0);
});

test('NFR-COMP-01-T16 when the strokes do not arrive the finished picture is shown', async ({
  page,
}) => {
  await page.route(/\/sketch\/.*\.json$/, (route) => route.abort());
  await page.goto('/status');
  await reachFooter(page, 'done');
  await expect(footerDrawing(page).locator('img')).toHaveCSS('opacity', '1');
});

test('US-FS-01-T32 a place is drawn when it is reached, and still opens its flights', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto('/destinations');
  const place = page.getByRole('link', { name: 'See flights to Paris, France: Eiffel Tower' });
  await place.scrollIntoViewIfNeeded();
  const drawing = place.locator('[data-drawn]');
  // The others wait their turn as a faint pencil sketch; pointing at one finishes it.
  await expect(drawing).toHaveAttribute('data-drawn', /queued|drawing|done/);
  await place.hover();
  await expect(drawing).toHaveAttribute('data-drawn', /drawing|done/);
  await expect(drawing).toHaveAttribute('data-drawn', 'done', { timeout: 30_000 });
  await place.click();
  await expect(page).toHaveURL(/\/search\?origin=CAI&destination=CDG$/);
});

test('NFR-USAB-01-T14 a button can be read before its drawing has loaded', async ({ page }) => {
  await page.route('**/sketch/**', (route) => route.abort());
  await page.goto('/status');
  const button = page.getByRole('main').getByRole('button', { name: 'Show flights' });
  await expect(button).toHaveCSS('background-color', 'rgb(216, 40, 31)');
  await expect(button).toHaveCSS('color', 'rgb(255, 255, 255)');
});
