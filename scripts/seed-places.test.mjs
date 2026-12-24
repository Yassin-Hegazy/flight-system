// Tests for the flights to the places of the walk. Run with: node --test scripts/seed-places.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HOME, schedule } from './seed-places.mjs';

/** The airports the walk's links open, read from the page's own list. */
const source = readFileSync(
  new URL('../apps/web/components/walk/destinations.ts', import.meta.url),
  'utf8',
);
const WALK = [...source.matchAll(/place\('[^)]*'([A-Z]{3})'\)/g)].map(([, code]) => code);
const between = (from, to) =>
  schedule().filter(({ origin, destination }) => origin === from && destination === to);

test('the walk has thirteen places, and home is one of them', () => {
  assert.equal(WALK.length, 13);
  assert.ok(WALK.includes(HOME));
});

test('every place has three flights a day from home and three back', () => {
  for (const code of WALK.filter((each) => each !== HOME)) {
    assert.equal(between(HOME, code).length, 3, `${HOME} to ${code}`);
    assert.equal(between(code, HOME).length, 3, `${code} to ${HOME}`);
  }
});

test('every flight can be booked in economy and in business, which costs more', () => {
  for (const { number, economy, business } of schedule()) {
    assert.ok(Number.isInteger(economy) && economy > 0, number);
    assert.ok(Number.isInteger(business) && business > economy, number);
  }
});

test('no flight number is used twice, and all are clear of the other demo flights', () => {
  const numbers = schedule().map(({ number }) => number);
  assert.equal(new Set(numbers).size, numbers.length);
  for (const number of numbers) assert.match(number, /^[A-Z0-9]{2}9\d{3}$/);
});
