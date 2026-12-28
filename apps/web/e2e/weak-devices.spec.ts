import { expect, type Page, test } from '@playwright/test';
import { drift } from '../components/walk/clouds';
import { audition, LEVELS, Pace, PHONE } from '../components/walk/pace';

/** The walk on weak phones and laptops: what they are spared, and how it slows down for them. */

const walk = (page: Page) => page.locator('section[aria-labelledby="hero-title"]');
const STEP = 1000 / 60;

/** Draws `seconds` of the walk at this many pictures a second. */
function run(pace: Pace, fps: number, seconds: number) {
  const said = [];
  for (let t = 0; t < seconds * 1000; t += 1000 / fps) said.push(pace.after(1000 / fps));
  return said.filter((word) => word !== 'fine');
}

/** The same while nobody scrolls: the page draws 30 a second then, unless the pace hopes for more. */
function rest(pace: Pace, fps: number, seconds: number) {
  const said = [];
  for (let t = 0; t < seconds * 1000;) {
    const took = 1000 / (pace.hopeful ? fps : Math.min(fps, 30));
    said.push(pace.after(took, !pace.hopeful));
    t += took;
  }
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

test('NFR-COMP-01-T31 the picture fills the screen when the address bar of a phone slides away', async ({
  browser,
  browserName,
  baseURL,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium can pretend to have such a bar');
  const phone = { isMobile: true, hasTouch: true, viewport: { width: 393, height: 852 } };
  const page = await browser.newPage({ ...phone, baseURL });
  await page.goto('/');
  // With its bar in sight this phone is 84 points shorter.
  const BAR = 84;
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setSmallViewportHeightDifferenceOverride', { difference: BAR });
  const small = () =>
    page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('div'));
      probe.style.cssText = 'position:fixed;height:100svh';
      const high = probe.offsetHeight;
      probe.remove();
      return high;
    });
  await expect.poll(small).toBe(852 - BAR);
  const scroll = (share: number) =>
    walk(page).evaluate((box: HTMLElement, at) => {
      const top = (box.offsetHeight - window.innerHeight) * at;
      window.scrollTo({ top, behavior: 'instant' });
    }, share);
  const bottom = (what: string) =>
    walk(page)
      .locator(what)
      .evaluate((it) => Math.round(it.getBoundingClientRect().bottom));

  for (const share of [0.02, 0.3, 0.6]) {
    await scroll(share);
    await expect.poll(() => bottom('canvas'), `at ${share}`).toBe(852);
  }
  // What can be read or pressed goes down with it: higher up it would lie over John.
  const link = () => bottom('a:text("Skip to search")');
  await expect.poll(link).toBeGreaterThan(852 - BAR);
  expect(await link()).toBeLessThanOrEqual(852);
  await page.close();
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

  test('NFR-COMP-01-T27 a phone that needs a second or more for each picture is let off at once', () => {
    for (const fps of [1.4, 1, 0.5]) {
      const pace = new Pace(0);
      const said = Array.from({ length: 4 }, () => pace.after(1000 / fps));
      expect(said, `${fps} pictures a second`).toContain('stop');
    }
  });

  test('NFR-COMP-01-T24 one long wait, as when the page was out of sight, does not count', () => {
    const pace = new Pace(0);
    for (let i = 0; i < 20; i += 1) {
      pace.after(5000);
      for (let k = 0; k < 60; k += 1) expect(pace.after(STEP)).toBe('fine');
    }
    expect(pace.level).toBe(0);
  });

  test('NFR-COMP-01-T34 a phone gives up brushstrokes before sharpness, and never its smooth edges', () => {
    const least = Math.min(...PHONE.map(({ share }) => share));
    PHONE.slice(1).forEach((now, i) => {
      const before = PHONE[i];
      expect(now.ratio * now.share, `level ${i + 1}`).toBeLessThan(before.ratio * before.share);
      // Below this the edges show on a screen with three pixels to a point.
      if (now.ratio < 1.25) expect(before.share, `level ${i + 1}`).toBe(least);
    });
    expect(PHONE[1].ratio).toBe(PHONE[0].ratio);
    expect(PHONE.every(({ smooth }) => smooth)).toBe(true);
  });

  test('NFR-COMP-01-T35 one slow second costs nothing', () => {
    for (const levels of [LEVELS, PHONE]) {
      const pace = new Pace(0, levels);
      for (let i = 0; i < 10; i += 1) {
        expect(run(pace, 16, 1)).toEqual([]);
        expect(run(pace, 60, 3)).toEqual([]);
      }
      expect(pace.level).toBe(0);
    }
  });

  test('NFR-COMP-01-T36 a phone that rests, and draws less on purpose, is not taken for a slow one', () => {
    const pace = new Pace(0, PHONE, 0);
    for (let t = 0; t < 20_000; t += 1000 / 23) expect(pace.after(1000 / 23, true)).toBe('fine');
    expect(pace.level).toBe(0);
  });

  test('NFR-COMP-01-T37 a phone gets back what it gave up, once it runs smoothly again', () => {
    const pace = new Pace(0, PHONE, 0);
    expect(run(pace, 16, 3)).toEqual(['less']);
    // A screen of 90 pictures a second shows every other one.
    expect(run(pace, 45, 15)).toEqual(['more']);
    expect(pace.level).toBe(0);
    // Thirty a second is all right, and no reason to ask for more.
    const saving = new Pace(2, PHONE, 0);
    expect(run(saving, 30, 60)).toEqual([]);
  });

  test('NFR-COMP-01-T38 it tries for more only once, and does not go up and down for ever', () => {
    // Level 2 runs smoothly on this phone, and everything above it does not.
    const pace = new Pace(2, PHONE, 0);
    const said: string[] = [];
    for (let second = 0; second < 600; second += 1)
      said.push(...run(pace, pace.level < 2 ? 18 : 60, 1));
    expect(said).toEqual(['more', 'less']);
    expect(pace.level).toBe(2);
    // Whoever comes back to the page is not put through it again.
    expect(run(new Pace(pace.level, PHONE, pace.limit), 60, 60)).toEqual([]);
  });

  test('NFR-COMP-01-T39 a computer is left at what it was found to manage', () => {
    expect(run(new Pace(1), 60, 60)).toEqual([]);
    expect(new Pace(1).hopeful).toBe(false);
  });

  test('NFR-COMP-01-T41 whoever stops to look gets the sharpness back without scrolling', () => {
    const pace = new Pace(3, PHONE, 0);
    expect(rest(pace, 60, 20)).toEqual(['more', 'more', 'more']);
    expect(pace.level).toBe(0);
    // With nothing left to win back, the phone may rest.
    expect(pace.hopeful).toBe(false);
  });

  test('NFR-COMP-01-T42 a phone with no speed to spare is soon left to rest', () => {
    // At rest it draws 30 a second whatever it could do, so that alone says nothing.
    for (const fps of [30, 36]) {
      const pace = new Pace(2, PHONE, 0);
      expect(rest(pace, fps, 6)).toEqual([]);
      expect(pace.hopeful, `${fps} pictures a second`).toBe(false);
      expect(rest(pace, fps, 60)).toEqual([]);
      // Once it has cooled down and is scrolled smoothly, it may hope again.
      run(pace, 60, 2);
      expect(pace.hopeful, `${fps} pictures a second, then 60`).toBe(true);
    }
  });
});

test.describe('the audition, before anybody sees the walk move', () => {
  /** A graphics card that needs this long for a picture at each level, from the most to the least. */
  const card = (...takes: number[]) => {
    const asked: number[] = [];
    const draw = (level: number) => {
      asked.push(level);
      return Promise.resolve(takes[level]);
    };
    return { asked, draw };
  };

  test('NFR-COMP-01-T28 a hopeless phone is asked for the least, a few times, and then left alone', async () => {
    const { asked, draw } = card(4000, 1800, 700);
    expect(await audition(draw)).toBeNull();
    expect(asked.length).toBeLessThanOrEqual(2);
    expect(new Set(asked)).toEqual(new Set([LEVELS.length - 1]));
  });

  test('NFR-COMP-01-T29 every other phone starts with as much as it can draw smoothly', async () => {
    expect(await audition(card(9, 5, 3).draw)).toBe(0);
    expect(await audition(card(70, 24, 14).draw)).toBe(1);
    expect(await audition(card(160, 80, 38).draw)).toBe(2);
  });

  test('NFR-COMP-01-T40 a phone has steps in between: too slow for the most is not the least', async () => {
    expect(await audition(card(60, 26, 18, 12, 8).draw, PHONE)).toBe(1);
    expect(await audition(card(90, 60, 27, 15, 9).draw, PHONE)).toBe(2);
    expect(await audition(card(4000, 3000, 2000, 1000, 700).draw, PHONE)).toBeNull();
  });

  test('NFR-COMP-01-T30 a card that is slow only until it has woken up is not turned away', async () => {
    const waking = [400, 60, 20];
    expect(await audition(() => Promise.resolve(waking.shift() ?? 8))).toBe(0);
  });
});
