import { expect, type Page, test } from '@playwright/test';
import { drift } from '../components/walk/clouds';
import { LEVELS, Pace } from '../components/walk/pace';

/** The walk on weak phones and laptops: what they are spared, and how it slows down for them. */

const walk = (page: Page) => page.locator('section[aria-labelledby="hero-title"]');
const STEP = 1000 / 60;

/** Draws `seconds` of the walk at this many pictures a second. */
function run(pace: Pace, fps: number, seconds: number) {
  const said = [];
  for (let t = 0; t < seconds * 1000; t += 1000 / fps) said.push(pace.after(1000 / fps));
  return said.filter((word) => word !== 'fine');
}

test('NFR-COMP-01-T18 the first picture of the walk comes with the page itself', async ({
  page,
}) => {
  const html = await (await page.request.get('/')).text();
  expect(html).toMatch(/<img[^>]+src="\/walk\/clouds\.webp"/);
});

/** Gives the browser these traits, and notes on the page whether anybody asks it for 3D. */
const pretend = (page: Page, traits: object) =>
  page.addInitScript((given) => {
    for (const [name, value] of Object.entries(given))
      Object.defineProperty(navigator, name, { value, configurable: true });
    HTMLCanvasElement.prototype.getContext = () => {
      document.documentElement.dataset.asked = 'yes';
      return null;
    };
  }, traits);

for (const [who, traits] of [
  ['has a very slow connection', { connection: { effectiveType: '2g' } }],
  ['has little memory', { deviceMemory: 2 }],
] as const)
  test(`NFR-COMP-01-T19 a phone that ${who} gets the pictures and none of the 3D`, async ({
    page,
  }) => {
    const heavy: string[] = [];
    page.on('request', (request) => {
      if (/\/walk\/.*\.(bin|json|png)$/.test(request.url())) heavy.push(request.url());
    });
    await pretend(page, traits);
    await page.goto('/');
    await expect(walk(page)).toHaveAttribute('data-state', 'still');
    await expect(walk(page).locator('img').first()).toBeVisible();
    // Nobody may so much as ask for 3D: that alone wakes the graphics card.
    await expect(page.locator('html')).not.toHaveAttribute('data-asked');
    expect(heavy).toEqual([]);
  });

// Browsers say "3g" of good mobile connections too, and saving data says nothing about the phone.
for (const [who, connection] of [
  ['is said to be on 3G', { effectiveType: '3g', saveData: false }],
  ['saves data', { effectiveType: '4g', saveData: true }],
] as const)
  test(`NFR-COMP-01-T25 a fast phone that ${who} is still asked whether it can draw 3D`, async ({
    page,
  }) => {
    await pretend(page, { connection, deviceMemory: 8 });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-asked', 'yes');
  });

test('NFR-COMP-01-T20 an upright screen gets upright pictures, with all the words in the sky', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(walk(page)).toHaveAttribute('data-state', 'still');
  await walk(page).evaluate((box: HTMLElement) =>
    window.scrollTo({ top: box.offsetHeight - window.innerHeight, behavior: 'instant' }),
  );
  const last = walk(page).locator('img[src="/walk/motto.webp"]');
  await expect(last).toHaveCSS('opacity', '1');
  await expect
    .poll(() => last.evaluate((img: HTMLImageElement) => img.currentSrc))
    .toMatch(/\/walk\/motto-tall\.webp$/);
});

test('NFR-COMP-01-T21 the pictures and models of the walk are kept for the next visit', async ({
  page,
}) => {
  for (const file of ['/walk/clouds.webp', '/walk/places.bin', '/sketch/hand.webp']) {
    const answer = await page.request.get(file);
    expect(answer.ok()).toBe(true);
    expect(answer.headers()['cache-control']).toContain('max-age=86400');
  }
});

test('US-FS-01-T37 the clouds move, but are still around him however long the page is left open', () => {
  expect(Math.abs(drift(10) - drift(0))).toBeGreaterThan(1);
  // Every second of three hours: they never go further than the width of a small cloud.
  for (let second = 0; second < 3 * 60 * 60; second += 1) {
    expect(Math.abs(drift(second))).toBeLessThanOrEqual(5);
  }
});

test.describe('the pace of the walk', () => {
  test('NFR-COMP-01-T22 a computer that keeps up is left alone', () => {
    const pace = new Pace(0);
    expect(run(pace, 60, 20)).toEqual([]);
    // A phone saving its battery draws thirty a second and no more.
    expect(run(pace, 30, 20)).toEqual([]);
    expect(pace.level).toBe(0);
  });

  test('NFR-COMP-01-T23 a slow one is asked for less, step by step, and then for nothing', () => {
    const pace = new Pace(0);
    expect(run(pace, 16, 3)).toContain('less');
    expect(pace.level).toBeGreaterThan(0);
    expect(run(pace, 8, 30).at(-1)).toBe('stop');
    expect(pace.level).toBe(LEVELS.length - 1);
  });

  test('NFR-COMP-01-T26 a short hiccup never takes the 3D away, only staying slow does', () => {
    const pace = new Pace(LEVELS.length - 1);
    for (let i = 0; i < 10; i += 1) {
      expect(run(pace, 12, 1.5)).toEqual([]);
      expect(run(pace, 40, 3)).toEqual([]);
    }
    expect(run(pace, 12, 6)).toContain('stop');
  });

  test('NFR-COMP-01-T24 one long wait, as when the page was out of sight, does not count', () => {
    const pace = new Pace(0);
    for (let i = 0; i < 20; i += 1) {
      pace.after(5000);
      for (let k = 0; k < 60; k += 1) expect(pace.after(STEP)).toBe('fine');
    }
    expect(pace.level).toBe(0);
  });
});
