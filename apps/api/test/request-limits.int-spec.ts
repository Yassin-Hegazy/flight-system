import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './support/app';
import { startTestDatabase, type TestDatabase } from './support/postgres';

/**
 * The limits a live site runs with. Every other test runs without them, because it sends far more
 * requests than a person would.
 */
describe('NFR-SEC-05 one visitor cannot use up the site', () => {
  let database: TestDatabase;
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.REQUEST_LIMITS = 'on';
    database = await startTestDatabase();
    app = await createTestApp(database.url);
    await app.listen(0);
  });

  afterAll(async () => {
    delete process.env.REQUEST_LIMITS;
    await app?.close();
    await database?.stop();
  });

  /** As the website's host passes a request on: the visitor first, then the host itself. */
  const from = (visitor: string, pending: request.Test) =>
    pending.set('x-forwarded-for', `${visitor}, 10.0.0.1`).set('x-requested-with', 'fetch');
  const askForLink = (visitor: string) =>
    from(visitor, request(app.getHttpServer()).post('/users/password-reset')).send({
      email: 'someone@example.com',
    });

  it('NFR-SEC-05-T01 the sixth reset email asked for in a minute is a 429; another visitor is not affected', async () => {
    for (let i = 0; i < 5; i += 1) await askForLink('203.0.113.1').expect(204);

    const refused = await askForLink('203.0.113.1').expect(429);

    expect(refused.body).toEqual({
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many requests. Please wait a minute and try again.',
      requestId: refused.headers['x-request-id'],
    });
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    await askForLink('203.0.113.2').expect(204);
  });

  it('NFR-SEC-05-T02 all routes together: 300 requests a minute, and the host may still ask if it is up', async () => {
    const paths = ['/flights/airports/suggestions?q=cai', '/users/me'];
    const get = (path: string) => from('203.0.113.3', request(app.getHttpServer()).get(path));
    for (let i = 0; i < 300; i += 20) {
      const batch = Array.from({ length: 20 }, (_, n) => get(paths[n % 2]));
      const statuses = (await Promise.all(batch)).map(({ status }) => status);
      expect(statuses).not.toContain(429);
    }

    await get(paths[0]).expect(429);
    await get(paths[1]).expect(429);
    await get('/health/live').expect(200);
  });
});
