import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * What every page shares: the painted sky with the header on it, the footer, and links that each
 * lead somewhere of their own. The API is stubbed at the network layer.
 */

async function stub(page: Page) {
  await page.route('**/api/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/users/me', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHENTICATED', message: 'Sign in.' } }),
  );
}

const PAGES = [
  '/',
  '/search',
  '/destinations',
  '/status',
  '/sign-in',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/nowhere',
];

test.beforeEach(({ page }) => stub(page));

test('NFR-COMP-01-T10 every link of the header leads somewhere of its own', async ({ page }) => {
  await page.goto('/');
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  if (!wide) await page.getByRole('button', { name: 'Menu' }).click();
  const links = page.getByRole('navigation', { name: 'Primary' }).getByRole('link');
  await expect(links).toHaveText([/Flights/, /Destinations/, /Flight status/, /Sign in/]);
  const hrefs = await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')));
  expect(hrefs).toEqual(['/search', '/destinations', '/status', '/sign-in']);
  await expect(page.getByRole('link', { name: 'aeron home' })).toHaveAttribute('href', '/');

  await links.filter({ hasText: 'Destinations' }).click();
  await expect(page).toHaveURL(/\/destinations$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Where do you want to go?');
});

for (const path of PAGES) {
  test(`NFR-COMP-01-T11 ${path} wears the same painted header and footer`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('banner').getByRole('link', { name: 'aeron home' })).toHaveText(
      'Aeron',
    );
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('Aeron makes dreams come true');
    await expect(footer).not.toContainText(/sky is not the limit|GIU|software construction/i);
    await expect(page.getByRole('banner')).not.toContainText(/worry less/i);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('US-FS-01-T42 a link to the site, shared somewhere, shows the painting and tells of John', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const said = (name: string) =>
    page.locator(`meta[property="${name}"], meta[name="${name}"]`).getAttribute('content');
  expect(await said('og:title')).toBe('Aeron makes dreams come true');
  expect(await said('og:description')).toMatch(/^John drew the whole world/);
  expect(await said('twitter:card')).toBe('summary_large_image');
  expect(await said('og:image:alt')).toBeTruthy();
  // LinkedIn wants 1200 points across, and an address with the name of the site in it.
  expect([await said('og:image:width'), await said('og:image:height')]).toEqual(['1200', '630']);
  const { pathname, search } = new URL((await said('og:image')) ?? '');
  const picture = await request.get(pathname + search);
  expect(picture.status()).toBe(200);
  expect(picture.headers()['content-type']).toBe('image/jpeg');
});

test('NFR-COMP-01-T12 an address that does not exist says so and leads back', async ({ page }) => {
  const response = await page.goto('/nowhere');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This place is not on the map.');
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Search flights' }),
  ).toHaveAttribute('href', '/search');
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

for (const path of [
  '/search?origin=CAI&destination=LHR&date=2026-12-10',
  '/flights/f-1',
  '/status?origin=CAI&destination=LHR&date=2026-12-10',
  '/sign-in',
]) {
  test(`NFR-COMP-01-T32 ${path.split('?')[0]} never shows its footer first and then pushes it away`, async ({
    page,
  }) => {
    // The API never answers: the page stays as short as it is while it loads.
    await page.route('**/api/**', () => {});
    for (const [width, height] of [
      [375, 812],
      [1440, 1000],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('contentinfo')).not.toBeInViewport();
    }
  });
}
