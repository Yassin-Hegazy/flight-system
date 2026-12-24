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

test('NFR-COMP-01-T33 a shared link has a title, a sentence and a wide picture', async ({
  page,
}) => {
  const content = (property: string) =>
    page.locator(`meta[property="og:${property}"]`).getAttribute('content');
  for (const [path, title] of [
    ['/', 'Aeron makes dreams come true'],
    ['/search', 'Search flights · Aeron'],
  ]) {
    await page.goto(path);
    expect(await content('title')).toBe(title);
    expect(await content('description')).toContain('demo');
    expect(await content('site_name')).toBe('Aeron');
    // LinkedIn wants at least 1200 pixels, nearly twice as wide as high.
    expect(await content('image:width')).toBe('1200');
    expect(await content('image:height')).toBe('630');
    expect(await content('image:alt')).toBeTruthy();
    const { pathname, search } = new URL((await content('image')) ?? '');
    const picture = await page.request.get(pathname + search);
    expect(picture.headers()['content-type']).toBe('image/jpeg');
  }
});

test('NFR-PRIV-01-T05 the search on the landing page says that this is a demo', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('This is a demo: the flights, the seats and the payments are not real.'),
  ).toBeVisible();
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
