import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** The destinations page: the thirteen painted places, each a link to its flights. */

async function open(page: Page) {
  await page.route('**/api/users/me', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHENTICATED', message: 'Sign in.' } }),
  );
  await page.route('**/api/flights/airports/suggestions?**', (route) =>
    route.fulfill({
      json: [{ code: 'NBO', name: 'Jomo Kenyatta', city: 'Nairobi', country: 'Kenya' }],
    }),
  );
  await page.goto('/destinations');
}

test('US-FS-01-T30 the destinations page shows thirteen painted places, each leading to its flights', async ({
  page,
}) => {
  await open(page);
  await expect(page.getByText(/^Thirteen places from John's sketchbook/)).toBeVisible();
  const places = page.getByRole('list', { name: 'Places' }).getByRole('listitem');
  await expect(places).toHaveCount(13);
  await expect(
    page.getByRole('link', { name: 'See flights to Paris, France: Eiffel Tower' }),
  ).toHaveAttribute('href', '/search?origin=CAI&destination=CDG');
  // No direct flight from Cairo: only where to is filled in.
  await expect(
    page.getByRole('link', { name: 'See flights to Tokyo, Japan: Red gates' }),
  ).toHaveAttribute('href', '/search?destination=HND');
});

test('US-FS-06-T17 any other city can be searched from the destinations page', async ({ page }) => {
  await open(page);
  const form = page.getByRole('form', { name: 'Another city' });
  await form.getByRole('button', { name: 'See flights' }).click();
  await expect(form.getByText('Type a city or an airport code.')).toBeVisible();
  await expect(page).toHaveURL(/\/destinations$/);

  await form.getByLabel('City or airport').fill('nbo');
  await form.getByRole('button', { name: 'See flights' }).click();
  await expect(page).toHaveURL(/\/search\?destination=NBO$/);
  const search = page.getByRole('form', { name: 'Search flights' });
  await expect(search.getByLabel('To', { exact: true })).toHaveValue('NBO');
});

test('NFR-USAB-01-T12 the destinations page has no detectable accessibility violations', async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
