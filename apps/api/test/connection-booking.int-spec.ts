import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOG_API, type CatalogApi } from '../src/modules/flight-catalog/index';
import { INVENTORY_API, type InventoryApi } from '../src/modules/inventory/index';
import { money } from '../src/shared/money';
import { createTestApp } from './support/app';
import { startTestDatabase, type TestDatabase } from './support/postgres';

const PASSWORD = 'correct horse battery';
const FIRST_FARE = 400_000;
const SECOND_FARE = 500_000;

const adult = (firstName: string) => ({
  firstName,
  lastName: 'Adel',
  birthDate: '1990-05-01',
  type: 'ADULT',
});

interface View {
  reference: string;
  status: string;
  amount: { amountMinor: number };
  segments: { flightId: string; cabin: string }[];
  passengers: { fare: { amountMinor: number } }[];
}

/** US-FS-08: a one-stop itinerary is one booking with two segments, held and paid together. */
describe('Connecting-flight booking', () => {
  let database: TestDatabase;
  let app: INestApplication<App>;
  let db: DataSource;
  let inventory: InventoryApi;
  let owner: string;
  let counter = 0;

  const server = () => request(app.getHttpServer());
  const post = (path: string, cookie = owner) =>
    server().post(path).set('x-requested-with', 'fetch').set('cookie', cookie);

  async function signIn(email: string) {
    await post('/users/register', '')
      .send({ email, password: PASSWORD, name: 'Mona Adel' })
      .expect(201);
    const login = await post('/users/sign-in', '').send({ email, password: PASSWORD }).expect(200);
    return (login.headers['set-cookie'] as unknown as string[])
      .find((value) => value.startsWith('flight_session='))!
      .split(';')[0];
  }

  /** A flight `hours` from now, lasting five hours, with `seats` Economy seats. */
  async function flight(
    origin: string,
    destination: string,
    hours: number,
    fare: number,
    seats = 20,
  ) {
    counter += 1;
    const departure = Date.now() + hours * 3_600_000;
    return db.transaction('READ COMMITTED', async (tx) => {
      const created = await app.get<CatalogApi>(CATALOG_API).createFlight(tx, {
        flightNumber: `MS${2200 + counter}`,
        airlineCode: 'MS',
        originCode: origin,
        destinationCode: destination,
        scheduledDepartureUtc: new Date(departure),
        scheduledArrivalUtc: new Date(departure + 5 * 3_600_000),
        fares: { ECONOMY: money(fare, 'EGP'), BUSINESS: money(fare * 3, 'EGP') },
      });
      if (!created.ok) throw new Error(created.error);
      await inventory.setCapacity(tx, created.value, 'ECONOMY', seats);
      return created.value;
    });
  }

  /** Cairo to London through Istanbul, with a comfortable three-hour layover. */
  const itinerary = async () => {
    const first = await flight('CAI', 'IST', 72, FIRST_FARE);
    const second = await flight('IST', 'LHR', 80, SECOND_FARE);
    return { first, second };
  };

  const book = (first: string, second: string, passengers = [adult('Mona'), adult('Karim')]) =>
    post('/bookings').send({
      flightId: first,
      connectionFlightId: second,
      cabin: 'ECONOMY',
      passengers,
    });

  async function load(id: string) {
    const result = await inventory.cabinLoad(id);
    if (!result.ok) throw new Error(result.error);
    return result.value.find((cabin) => cabin.cabin === 'ECONOMY')!;
  }

  beforeAll(async () => {
    database = await startTestDatabase();
    app = await createTestApp(database.url);
    await app.listen(0, '127.0.0.1');
    db = app.get(DataSource);
    inventory = app.get<InventoryApi>(INVENTORY_API);
    owner = await signIn('connection@example.com');
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
  });

  it('US-FS-08-T10 a connection is one booking with two segments, both legs held together', async () => {
    const { first, second } = await itinerary();

    const booking = (await book(first, second).expect(201)).body as View;

    expect(booking.segments).toEqual([
      { flightId: first, cabin: 'ECONOMY' },
      { flightId: second, cabin: 'ECONOMY' },
    ]);
    expect(booking.amount.amountMinor).toBe(2 * (FIRST_FARE + SECOND_FARE));
    expect(booking.passengers.map(({ fare }) => fare.amountMinor)).toEqual([
      FIRST_FARE + SECOND_FARE,
      FIRST_FARE + SECOND_FARE,
    ]);
    expect((await load(first)).activeHeldSeats).toBe(2);
    expect((await load(second)).activeHeldSeats).toBe(2);
  });

  it('US-FS-08-T11 the second leg must leave the first leg’s destination', async () => {
    const first = await flight('CAI', 'IST', 72, FIRST_FARE);
    const elsewhere = await flight('CAI', 'LHR', 80, SECOND_FARE);

    const refused = await book(first, elsewhere).expect(400);

    expect(refused.body).toMatchObject({
      fieldErrors: { connectionFlightId: expect.any(String) },
    });
    expect((await load(first)).activeHeldSeats).toBe(0);
  });

  it('US-FS-08-T12 a layover under 45 minutes is refused', async () => {
    const first = await flight('CAI', 'IST', 72, FIRST_FARE);
    // The first flight lands at +77 h; leaving at +77 h leaves no time to change planes.
    const tight = await flight('IST', 'LHR', 77, SECOND_FARE);

    const refused = await book(first, tight).expect(400);

    expect(refused.body).toMatchObject({
      fieldErrors: { connectionFlightId: expect.any(String) },
    });
    expect((await load(first)).activeHeldSeats).toBe(0);
  });

  it('US-FS-08-T13 a booking cannot be both a round trip and a connection', async () => {
    const { first, second } = await itinerary();
    const back = await flight('LHR', 'CAI', 144, SECOND_FARE);

    const refused = await post('/bookings')
      .send({
        flightId: first,
        connectionFlightId: second,
        returnFlightId: back,
        cabin: 'ECONOMY',
        passengers: [adult('Mona')],
      })
      .expect(400);

    expect(refused.body).toMatchObject({
      fieldErrors: { connectionFlightId: expect.any(String) },
    });
  });

  it('US-FS-08-T14 paying commits both legs and issues one ticket per passenger per leg', async () => {
    const { first, second } = await itinerary();
    const { reference } = (await book(first, second).expect(201)).body as View;

    await post(`/bookings/${reference}/payments`)
      .set('idempotency-key', randomUUID())
      .send({ token: 'tok_success' })
      .expect(201);

    expect((await load(first)).committedSeats).toBe(2);
    expect((await load(second)).committedSeats).toBe(2);
    const tickets = (
      await server().get(`/bookings/${reference}/tickets`).set('cookie', owner).expect(200)
    ).body as { flight: { flightNumber: string } }[];
    expect(tickets).toHaveLength(4);
  });
});
