#!/usr/bin/env node
/**
 * Prepares a hosted database (Render, Neon, ...) for a deployed demo: applies the migrations,
 * then seeds an administrator, a demo traveler and two weeks of flights.
 *
 *   pnpm db:seed:remote
 *
 * It asks for the database's external connection string and for the two accounts' emails and
 * passwords. Production refuses the public local passwords, so choose your own. Nothing is
 * written to disk: the values live only in this process. Safe to run again, for example when
 * the seeded flights run out after 14 days.
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

/**
 * A hosted database reached from outside its provider's network needs TLS. Adds
 * sslmode=require unless the URL already sets an sslmode or points at this machine. Pure.
 */
export function withTls(databaseUrl) {
  const url = new URL(databaseUrl);
  if (url.searchParams.has('sslmode')) return databaseUrl;
  if (['localhost', '127.0.0.1', '::1'].includes(url.hostname)) return databaseUrl;
  url.searchParams.set('sslmode', 'require');
  return url.toString();
}

/** The environment the migration and seed run with. Pure. */
export function seedEnvironment(answers) {
  return {
    DATABASE_URL: withTls(answers.databaseUrl),
    NODE_ENV: 'production',
    SEED_DEMO_ACCOUNTS: 'false',
    ADMIN_EMAIL: answers.adminEmail,
    ADMIN_NAME: 'Administrator',
    ADMIN_PASSWORD: answers.adminPassword,
    DEMO_TRAVELER_EMAIL: answers.travelerEmail,
    DEMO_TRAVELER_PASSWORD: answers.travelerPassword,
    SEED_WORLD: answers.world ? 'true' : 'false',
  };
}

async function ask() {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const required = async (question) => {
    for (;;) {
      const answer = (await prompt.question(question)).trim();
      if (answer) return answer;
    }
  };
  console.log('Values are used for this run only and never saved.\n');
  const answers = {
    databaseUrl: await required('External database URL: '),
    adminEmail: await required('Administrator email: '),
    adminPassword: await required('Administrator password (10+ characters): '),
    travelerEmail: await required('Demo traveler email: '),
    travelerPassword: await required('Demo traveler password (10+ characters): '),
    world: !/^n/i.test(
      await prompt.question('Seed the world network, about 52,000 flights? [Y/n] '),
    ),
  };
  prompt.close();
  return answers;
}

function run(root, env, label, args) {
  console.log(`\n${label}`);
  const status =
    spawnSync('pnpm', args, {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, ...env },
      // On Windows, pnpm is a .cmd shim that needs a shell.
      shell: process.platform === 'win32',
    }).status ?? 1;
  if (status !== 0) console.log(`\nFailed: ${label}`);
  return status;
}

async function main(root) {
  const env = seedEnvironment(await ask());
  if (run(root, env, 'Apply migrations', ['--filter', 'api', 'run', 'db:migrate']) !== 0) return 1;
  const seed = ['--filter', 'api', 'exec', 'node', 'dist/database/seed-demo.main.js'];
  if (run(root, env, 'Seed demo data', seed) !== 0) return 1;
  console.log('\nDone. Sign in on the deployed site with the accounts you just chose.');
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  process.exitCode = await main(root);
}
