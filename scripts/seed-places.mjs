#!/usr/bin/env node
/**
 * Flights to the thirteen places of the walk: from Cairo to each of them and back, three times a
 * day, for the next 30 days, with seats in economy and in business.
 *
 *   pnpm db:seed:places
 *
 * `pnpm bootstrap` runs it too. It goes through the Catalog's and the Inventory's own rules, like
 * the other seeds, and needs a migrated database (DATABASE_URL, or apps/api/.env). Safe to run
 * again: flights that are already there stay as they are, and the days since the last run are added.
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The airline's home airport, where the walk begins: the pyramids of Giza are beside it. */
export const HOME = 'CAI';
export const DAYS = 30;
const DAY_MS = 86_400_000;
const SEATS = { ECONOMY: 180, BUSINESS: 24 };
/** A business seat costs this many economy ones, as on the other demo flights. */
const BUSINESS = 4;
/** Flights written at the same time, each on its own database connection. */
const WORKERS = 6;
/** Clear of the numbers the other seeds use. */
const FIRST_NUMBER = 9001;

/** Airport, the airline that shares the route with EgyptAir, minutes in the air, fare in EGP. */
const PLACES = [
  ['FCO', 'AZ', 195, 10_500],
  ['CDG', 'AF', 280, 14_000],
  ['PEK', 'CA', 595, 26_200],
  ['HND', 'JL', 720, 30_000],
  ['LAX', 'AA', 915, 35_000],
  ['LHR', 'BA', 295, 14_500],
  ['PSA', 'AZ', 215, 11_500],
  ['DEL', 'AI', 360, 16_400],
  ['DXB', 'EK', 215, 12_500],
  ['JFK', 'DL', 695, 32_000],
  ['SFO', 'AA', 900, 34_500],
  ['SYD', 'QF', 1035, 40_000],
];
/** Local time at the airport it leaves from, its share of the fare, and who flies it. */
const OUT = [
  ['08:30', 1, 'MS'],
  ['14:15', 1.15, 'partner'],
  ['22:40', 0.9, 'MS'],
];
const BACK = [
  ['07:50', 0.95, 'MS'],
  ['13:20', 1.1, 'partner'],
  ['21:10', 0.9, 'MS'],
];

/** Every flight of one day. Pure. Fares are in piastres. */
export function schedule() {
  let number = FIRST_NUMBER;
  return PLACES.flatMap(([code, partner, minutes, fare]) =>
    [
      [HOME, code, OUT],
      [code, HOME, BACK],
    ].flatMap(([origin, destination, times]) =>
      times.map(([departs, share, by]) => {
        const airline = by === 'partner' ? partner : by;
        // Whole tens of pounds.
        const economy = Math.round((fare * share) / 10) * 1000;
        return {
          number: `${airline}${number++}`,
          airline,
          origin,
          destination,
          departs,
          minutes,
          economy,
          business: economy * BUSINESS,
        };
      }),
    ),
  );
}

/** The API's own modules, from its build: `pnpm --filter api run build` makes them. */
function api() {
  const require = createRequire(new URL('../apps/api/package.json', import.meta.url));
  require('reflect-metadata');
  return {
    ...require('@nestjs/core'),
    ...require('typeorm'),
    ...require('./dist/app.module.js'),
    ...require('./dist/modules/flight-catalog/index.js'),
    ...require('./dist/modules/inventory/index.js'),
    ...require('./dist/shared/money.js'),
    ...require('./dist/shared/time.js'),
  };
}

async function main() {
  const { NestFactory, DataSource, AppModule, ...rules } = api();
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const catalog = app.get(rules.CATALOG_API);
    const inventory = app.get(rules.INVENTORY_API);
    const database = app.get(DataSource);
    const flights = schedule();
    const airports = await catalog.getAirports([...new Set(flights.map(({ origin }) => origin))]);
    const zones = new Map(airports.map(({ code, timezone }) => [code, timezone]));
    const count = { created: 0, existing: 0 };

    const now = Date.now();
    const dates = Array.from({ length: DAYS }, (_, day) =>
      new Date(now + (day + 1) * DAY_MS).toISOString().slice(0, 10),
    );
    const queue = dates.flatMap((date) => flights.map((flight) => ({ date, flight })));
    const work = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { date, flight } = next;
        const zone = zones.get(flight.origin);
        if (!zone) throw new Error(`No airport ${flight.origin}: run \`pnpm bootstrap\` first.`);
        const departure = rules.localDepartureInstant(date, flight.departs, zone);
        // The clocks go forward over this time today.
        if (!departure) continue;
        // The flight and its seats commit together, so there is none that nobody can book.
        const outcome = await database.transaction(async (tx) => {
          const created = await catalog.createFlight(tx, {
            flightNumber: flight.number,
            airlineCode: flight.airline,
            originCode: flight.origin,
            destinationCode: flight.destination,
            scheduledDepartureUtc: departure,
            scheduledArrivalUtc: new Date(departure.getTime() + flight.minutes * 60_000),
            fares: {
              ECONOMY: rules.money(flight.economy, 'EGP'),
              BUSINESS: rules.money(flight.business, 'EGP'),
            },
          });
          if (!created.ok) return created;
          for (const [cabin, seats] of Object.entries(SEATS)) {
            const set = await inventory.setCapacity(tx, created.value, cabin, seats);
            if (!set.ok) throw new Error(`Inventory refused seats for ${flight.number}`);
          }
          return created;
        });
        if (outcome.ok) count.created += 1;
        else if (outcome.error === 'DUPLICATE_FLIGHT') count.existing += 1;
        else throw new Error(`The Catalog refused ${flight.number} on ${date}: ${outcome.error}`);
      }
    };
    await Promise.all(Array.from({ length: WORKERS }, work));
    console.log(
      `Flights to the places of the walk: ${count.created} created, ${count.existing} already there.`,
    );
  } finally {
    await app.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
