import type { EventEmitter } from 'node:events';
import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './support/app';
import { startTestDatabase, type TestDatabase } from './support/postgres';

/**
 * A free Neon database sleeps after five quiet minutes, and only a sleeping database costs no
 * hours. So with nobody on the site, the scheduled jobs must leave it alone.
 */
describe('NFR-REL-02 the scheduled jobs on a quiet site', () => {
  let database: TestDatabase;
  let app: INestApplication<App>;
  let queries = 0;

  beforeAll(async () => {
    database = await startTestDatabase();
    app = await createTestApp(database.url);
    const { master } = app.get(DataSource).driver as unknown as { master: EventEmitter };
    // The test decides when a minute passes, not the clock.
    for (const job of app.get(SchedulerRegistry).getCronJobs().values()) await job.stop();
    // Every query and every transaction first takes a connection from the pool.
    master.on('acquire', () => (queries += 1));
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
  });

  /** What the scheduler does once a minute; returns how often the database was reached. */
  async function minute(): Promise<number> {
    const before = queries;
    const jobs = [...app.get(SchedulerRegistry).getCronJobs().values()];
    expect(jobs).toHaveLength(4);
    await Promise.all(jobs.map((job) => job.fireOnTick()));
    return queries - before;
  }

  it('NFR-REL-02-T15 they reach the database after a start and after a write, and not otherwise', async () => {
    expect(await minute()).toBeGreaterThan(0);
    expect(await minute()).toBe(0);
    expect(await minute()).toBe(0);

    // Reading the site, and the host asking whether the API is up, create no work.
    await request(app.getHttpServer()).get('/health/live').expect(200);
    await request(app.getHttpServer()).get('/flights/airports/suggestions?q=cai').expect(200);
    expect(await minute()).toBe(0);

    await request(app.getHttpServer())
      .post('/users/register')
      .set('x-requested-with', 'test')
      .send({ email: 'quiet@example.com', password: 'Correct-Horse-2026', name: 'Quiet Night' })
      .expect(201);
    expect(await minute()).toBeGreaterThan(0);
    expect(await minute()).toBe(0);
  });
});
