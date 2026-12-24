import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Register (US-USR-04), sign in / out (US-USR-05) and forgot password (US-USR-08) from the
 * traveler's side. The API is stubbed:
 * the session is a flag the stub flips, standing in for the HttpOnly cookie the browser never reads.
 */

const NOUR = { id: 'u-1', email: 'nour@example.com', name: 'Nour Hassan', role: 'TRAVELER' };
const RESET_TOKEN = 'a-secret_from-the-email';
const error = (status: number, body: object) => ({ status, json: { requestId: 'e2e', ...body } });

async function stubAccount(page: Page, signedIn = false) {
  const state = { signedIn, writesWithoutCsrf: 0 };
  page.on('request', (request) => {
    if (request.method() !== 'GET' && !request.headers()['x-requested-with']) {
      state.writesWithoutCsrf += 1;
    }
  });
  await page.route('**/api/users/me', (route) =>
    state.signedIn
      ? route.fulfill({ json: NOUR })
      : route.fulfill(error(401, { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' })),
  );
  await page.route('**/api/users/sign-in', (route) => {
    const body = route.request().postDataJSON() as { email: string; password: string };
    if (body.password !== 'Correct-Horse-2026') {
      return route.fulfill(
        error(401, { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' }),
      );
    }
    state.signedIn = true;
    return route.fulfill({ json: NOUR });
  });
  await page.route('**/api/users/sign-out', (route) => {
    state.signedIn = false;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/users/register', (route) => {
    const body = route.request().postDataJSON() as { email: string; password: string };
    if (body.password.length < 10) {
      const message = 'password must be at least 10 characters';
      return route.fulfill(
        error(400, {
          code: 'VALIDATION_ERROR',
          message: 'Some fields are invalid.',
          fieldErrors: { password: message },
        }),
      );
    }
    if (body.email === 'taken@example.com') {
      return route.fulfill(
        error(409, { code: 'EMAIL_TAKEN', message: 'An account with this email already exists.' }),
      );
    }
    return route.fulfill({ status: 201, json: { id: 'u-1' } });
  });
  await page.route('**/api/users/password-reset', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/users/password-reset/confirm', (route) => {
    const body = route.request().postDataJSON() as { token: string; password: string };
    if (body.password.length < 10) {
      return route.fulfill(
        error(400, {
          code: 'VALIDATION_ERROR',
          message: 'Some fields are invalid.',
          fieldErrors: { password: 'Password must be at least 10 characters' },
        }),
      );
    }
    if (body.token !== RESET_TOKEN) {
      const message = 'This link has expired or was already used. Ask for a new one.';
      return route.fulfill(error(400, { code: 'RESET_LINK_INVALID', message }));
    }
    state.signedIn = false;
    return route.fulfill({ status: 204 });
  });
  return state;
}

const header = (page: Page) => page.getByRole('banner');

test('US-USR-05-T20 signing in shows who is signed in, and signing out ends it', async ({
  page,
}) => {
  const state = await stubAccount(page);
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('nour@example.com');
  await page.getByLabel('Password').fill('Correct-Horse-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/$/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(header(page).getByText('Nour Hassan')).toBeVisible();

  await header(page).getByRole('button', { name: 'Sign out' }).click();
  await expect(header(page).getByRole('link', { name: 'Sign in' })).toBeVisible();
  expect(state.writesWithoutCsrf).toBe(0);
});

test('US-USR-05-T21 a wrong password says so and keeps the traveler on the form', async ({
  page,
}) => {
  await stubAccount(page);
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('nour@example.com');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'Email or password is incorrect.',
  );
  await expect(page).toHaveURL(/\/sign-in/);
});

test('US-USR-05-T22 after signing in the traveler returns to the page that sent them', async ({
  page,
}) => {
  await stubAccount(page);
  await page.goto('/sign-in?next=%2Fsearch');
  await page.getByLabel('Email').fill('nour@example.com');
  await page.getByLabel('Password').fill('Correct-Horse-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/search$/);
});

test('US-USR-04-T20 registering creates the account and signs the traveler in', async ({
  page,
}) => {
  await stubAccount(page);
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Nour Hassan');
  await page.getByLabel('Email').fill('nour@example.com');
  await page.getByLabel('Password').fill('Correct-Horse-2026');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/$/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(header(page).getByText('Nour Hassan')).toBeVisible();
});

test('US-USR-04-T21 a field the API rejects shows its message next to that field', async ({
  page,
}) => {
  await stubAccount(page);
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Nour Hassan');
  await page.getByLabel('Email').fill('nour@example.com');
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();

  const password = page.getByLabel('Password');
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(password).toHaveAccessibleDescription(/password must be at least 10 characters/);
});

test('US-USR-04-T22 an email that is already registered is reported above the form', async ({
  page,
}) => {
  await stubAccount(page);
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Nour Hassan');
  await page.getByLabel('Email').fill('taken@example.com');
  await page.getByLabel('Password').fill('Correct-Horse-2026');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'An account with this email already exists.',
  );
});

test('US-USR-08-T28 from sign in to an email with a link, without telling who has an account', async ({
  page,
}) => {
  const state = await stubAccount(page);
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);

  await page.getByLabel('Email').fill(' nour@example.com ');
  const asked = page.waitForRequest('**/api/users/password-reset');
  await page.getByRole('button', { name: 'Send the link' }).click();
  expect((await asked).postDataJSON()).toEqual({ email: 'nour@example.com' });

  const answer = page.getByRole('main').getByRole('status');
  await expect(answer).toContainText('If nour@example.com has an account');
  await expect(answer).toContainText('30 minutes');
  expect(state.writesWithoutCsrf).toBe(0);

  await page.getByRole('button', { name: 'Ask again' }).click();
  await expect(page.getByLabel('Email')).toBeVisible();
});

test('US-USR-08-T29 the link sets a new password, and its secret is only sent to be used', async ({
  page,
}) => {
  await stubAccount(page, true);
  const leaks: string[] = [];
  page.on('request', (request) => {
    const { referer = '' } = request.headers();
    if (`${request.url()} ${referer}`.includes(RESET_TOKEN)) leaks.push(request.url());
  });
  // A device that is still signed in is signed out by the new password.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/reset-password#token=${RESET_TOKEN}`);
  await expect(header(page).getByText('Nour Hassan')).toBeVisible();

  await page.getByLabel('New password').fill('Correct-Horse-2026');
  await page.getByRole('button', { name: 'Save the new password' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText(
    'Your password is changed',
  );
  await expect(header(page).getByRole('link', { name: 'Sign in' })).toBeVisible();
  // Playwright leaves the part after "#" in the page's own address, which is never sent.
  expect(leaks.filter((url) => !url.includes('#'))).toEqual([]);

  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill('nour@example.com');
  await page.getByLabel('Password').fill('Correct-Horse-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(header(page).getByText('Nour Hassan')).toBeVisible();
});

for (const [name, hash] of [
  ['used or expired', '#token=an-old-one'],
  ['cut off', ''],
]) {
  test(`US-USR-08-T30 a link that is ${name} says so and offers a new one`, async ({ page }) => {
    await stubAccount(page);
    await page.goto(`/reset-password${hash}`);
    await page.getByLabel('New password').fill('Correct-Horse-2026');
    await page.getByRole('button', { name: 'Save the new password' }).click();

    await expect(page.getByRole('main').getByRole('alert')).toContainText('This link has expired');
    await page.getByRole('link', { name: 'Send me a new link' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
  });
}

test('US-USR-08-T31 a password that is too short is reported at its field', async ({ page }) => {
  await stubAccount(page);
  await page.goto(`/reset-password#token=${RESET_TOKEN}`);
  await page.getByLabel('New password').fill('short');
  await page.getByRole('button', { name: 'Save the new password' }).click();

  const password = page.getByLabel('New password');
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(password).toHaveAccessibleDescription(/Password must be at least 10 characters/);
});

test('NFR-USAB-01-T06 the account pages for visitors have no detectable accessibility violations', async ({
  page,
}) => {
  await stubAccount(page);
  for (const path of ['/sign-in', '/register', '/forgot-password', '/reset-password']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations, path).toEqual([]);
  }
});
