import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedEnvironment, withTls } from './seed-remote.mjs';

test('a hosted database URL gets sslmode=require', () => {
  assert.equal(
    withTls('postgresql://flights:secret@db.oregon-postgres.render.com/flights'),
    'postgresql://flights:secret@db.oregon-postgres.render.com/flights?sslmode=require',
  );
});

test('an sslmode the URL already sets is kept', () => {
  const url = 'postgresql://u:p@ep-cool.neon.tech/db?sslmode=verify-full';
  assert.equal(withTls(url), url);
});

test('a database on this machine is left without TLS', () => {
  const url = 'postgresql://flights:flights@localhost:5432/flights';
  assert.equal(withTls(url), url);
});

test('the seed runs in production with the chosen accounts and the public demo accounts off', () => {
  const env = seedEnvironment({
    databaseUrl: 'postgresql://u:p@host.example/db',
    adminEmail: 'admin@aeron.dev',
    adminPassword: 'Admin-Chosen-2026!',
    travelerEmail: 'traveler@aeron.dev',
    travelerPassword: 'Traveler-Chosen-2026!',
    world: false,
  });
  assert.equal(env.NODE_ENV, 'production');
  assert.equal(env.SEED_DEMO_ACCOUNTS, 'false');
  assert.equal(env.ADMIN_PASSWORD, 'Admin-Chosen-2026!');
  assert.equal(env.DEMO_TRAVELER_EMAIL, 'traveler@aeron.dev');
  assert.equal(env.SEED_WORLD, 'false');
  assert.match(env.DATABASE_URL, /sslmode=require$/);
});
