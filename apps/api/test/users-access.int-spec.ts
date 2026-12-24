import type { INestApplication } from '@nestjs/common';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { seedAdmin } from '../src/database/seed-admin';
import { MAIL_TRANSPORT, type MailMessage } from '../src/shared/mail';
import { createTestApp } from './support/app';
import { startTestDatabase, type TestDatabase } from './support/postgres';

const PASSWORD = 'correct horse battery';

describe('Users and Access over HTTP', () => {
  let database: TestDatabase;
  let app: INestApplication<App>;
  let emailCounter = 0;

  beforeAll(async () => {
    database = await startTestDatabase();
    app = await createTestApp(database.url);
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
  });

  /**
   * What the web app sends: state-changing requests carry X-Requested-With, which a cross-site
   * form cannot set (NFR-SEC-04).
   */
  const http = () => {
    const server = request(app.getHttpServer());
    return {
      get: (url: string) => server.get(url),
      post: (url: string) => server.post(url).set('x-requested-with', 'fetch'),
      patch: (url: string) => server.patch(url).set('x-requested-with', 'fetch'),
      delete: (url: string) => server.delete(url).set('x-requested-with', 'fetch'),
    };
  };

  /** A request as a cross-site form post would make it: no custom header. */
  const crossSite = () => request(app.getHttpServer());

  /** A fresh, unique email for each test, so tests do not depend on each other. */
  const newEmail = () => `traveler${++emailCounter}@example.com`;

  const register = (email: string, password = PASSWORD) =>
    http().post('/users/register').send({ email, password, name: 'Test Traveler' });

  const signIn = (email: string, password = PASSWORD) =>
    http().post('/users/sign-in').send({ email, password });

  /** Registers and signs in a new traveler; returns their email and session cookie. */
  async function signedInTraveler(): Promise<{ email: string; cookie: string }> {
    const email = newEmail();
    await register(email).expect(201);
    const response = await signIn(email).expect(200);
    return { email, cookie: sessionCookieOf(response).split(';')[0] };
  }

  const withoutRequestId = (body: unknown) => ({
    ...(body as Record<string, unknown>),
    requestId: undefined,
  });

  function sessionCookieOf(response: Response): string {
    const header = response.headers['set-cookie'] as unknown as string[] | undefined;
    const cookie = header?.find((value) => value.startsWith('flight_session='));
    if (!cookie) throw new Error('No session cookie was set');
    return cookie;
  }

  describe('US-USR-05 Sign in and sign out', () => {
    it('US-USR-05-T06 the session token travels only in an HttpOnly, SameSite cookie', async () => {
      const email = newEmail();
      await register(email);

      const response = await signIn(email);

      const cookie = sessionCookieOf(response);
      const token = cookie.split(';')[0].slice('flight_session='.length);
      expect(cookie).toMatch(/;\s*HttpOnly/i);
      expect(cookie).toMatch(/;\s*SameSite=Lax/i);
      expect(JSON.stringify(response.body)).not.toContain(token);
    });
  });

  describe('NFR-ERR-01 failures use real status codes and the shared error shape', () => {
    it('US-USR-05-T01 a wrong password and an unknown email get the same 401 body', async () => {
      const email = newEmail();
      await register(email).expect(201);

      const wrongPassword = await signIn(email, 'wrong password!').expect(401);
      const unknownEmail = await signIn(newEmail(), 'wrong password!').expect(401);

      expect(wrongPassword.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
      expect(withoutRequestId(wrongPassword.body)).toEqual(withoutRequestId(unknownEmail.body));
    });

    it('US-USR-04-T01 email unique ignoring case (409); password boundary 9 vs 10 characters', async () => {
      const email = newEmail();
      await register(email).expect(201);
      const duplicate = await register(email.toUpperCase()).expect(409);
      expect(duplicate.body.code).toBe('EMAIL_TAKEN');

      const nine = await register(newEmail(), '123456789').expect(400);
      expect(nine.body.fieldErrors).toHaveProperty('password');
      await register(newEmail(), '1234567890').expect(201);
    });

    it('US-USR-02-T07 who-am-I includes the phone on file, null until one is saved', async () => {
      const { cookie } = await signedInTraveler();
      const before = await http().get('/users/me').set('cookie', cookie).expect(200);
      expect(before.body).toMatchObject({ role: 'TRAVELER', phone: null });

      await http()
        .patch('/users/me')
        .set('cookie', cookie)
        .send({ phone: '+20 100 000 0000' })
        .expect(204);

      const after = await http().get('/users/me').set('cookie', cookie).expect(200);
      expect(after.body.phone).toBe('+20 100 000 0000');
    });

    it('US-USR-02-T10 a null or empty phone removes it; a null name is a 400 and changes nothing', async () => {
      const { cookie } = await signedInTraveler();
      const patch = (body: object) => http().patch('/users/me').set('cookie', cookie).send(body);
      const me = async () =>
        (await http().get('/users/me').set('cookie', cookie)).body as {
          name: string;
          phone: string | null;
        };

      for (const phone of [null, '']) {
        await patch({ phone: '+20 100 000 0000' }).expect(204);
        await patch({ phone }).expect(204);
        expect((await me()).phone).toBeNull();
      }

      const nullName = await patch({ name: null }).expect(400);
      expect(nullName.body.fieldErrors).toHaveProperty('name');
      expect((await me()).name).toBe('Test Traveler');
    });

    it('US-USR-02-T01 profile errors are a 400 with one message per field', async () => {
      const { cookie } = await signedInTraveler();

      const badName = await http()
        .patch('/users/me')
        .set('cookie', cookie)
        .send({ name: 'A' })
        .expect(400);
      expect(badName.body.fieldErrors).toHaveProperty('name');

      const emailWithoutPassword = await http()
        .patch('/users/me')
        .set('cookie', cookie)
        .send({ email: newEmail() })
        .expect(400);
      expect(emailWithoutPassword.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        fieldErrors: { currentPassword: expect.any(String) },
      });
    });

    it('US-USR-07-T01 a wrong current password is a 400 on the current field', async () => {
      const { cookie } = await signedInTraveler();
      const response = await http()
        .patch('/users/me/password')
        .set('cookie', cookie)
        .send({ current: 'not my password', next: 'a brand new password' })
        .expect(400);
      expect(response.body.fieldErrors).toHaveProperty('current');
    });

    it('US-USR-06-T01 the 11th saved traveler is refused with 409; the 10th is accepted', async () => {
      const { cookie } = await signedInTraveler();
      for (let i = 1; i <= 10; i += 1) {
        await http()
          .post('/users/me/saved-travelers')
          .set('cookie', cookie)
          .send({ name: `Traveler ${String.fromCharCode(64 + i)}`, dateOfBirth: '1990-01-01' })
          .expect(201);
      }
      const eleventh = await http()
        .post('/users/me/saved-travelers')
        .set('cookie', cookie)
        .send({ name: 'Traveler Eleven', dateOfBirth: '1990-01-01' })
        .expect(409);
      expect(eleventh.body.code).toBe('SAVED_TRAVELER_LIMIT');
    });
  });
  describe('US-USR-04 concurrent registration', () => {
    it('US-USR-04-T08 two simultaneous sign-ups for one mailbox: one 201, one 409, never a 500', async () => {
      const email = newEmail();
      const responses = await Promise.all([register(email), register(email.toUpperCase())]);
      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    });
  });
  describe('US-USR-07 Change my password', () => {
    it('US-USR-07-T02 the session that changes the password stays; every other session is signed out', async () => {
      const { email, cookie: laptop } = await signedInTraveler();
      const phone = sessionCookieOf(await signIn(email).expect(200)).split(';')[0];

      await http()
        .patch('/users/me/password')
        .set('cookie', laptop)
        .send({ current: PASSWORD, next: 'a completely new password' })
        .expect(204);

      await http().get('/users/me').set('cookie', laptop).expect(200);
      await http().get('/users/me').set('cookie', phone).expect(401);
    });
  });
  describe('US-USR-08 Reset a forgotten password', () => {
    const NEW_PASSWORD = 'a completely new password';
    const mailsTo = (email: string) =>
      app
        .get<{ outbox: MailMessage[] }>(MAIL_TRANSPORT)
        .outbox.filter((message) => message.to === email);
    const ask = (email: string) => http().post('/users/password-reset').send({ email });
    const confirm = (token: string, password = NEW_PASSWORD) =>
      http().post('/users/password-reset/confirm').send({ token, password });

    /** Asks for a link and returns its secret, once the email has left. */
    async function linkFor(email: string): Promise<string> {
      const before = mailsTo(email).length;
      await ask(email).expect(204);
      await vi.waitFor(() => expect(mailsTo(email)).toHaveLength(before + 1));
      return /#token=([\w-]+)/.exec(mailsTo(email).at(-1)!.text)![1];
    }

    it('US-USR-08-T21 from the email to a new password: the old one and every device stop working', async () => {
      const { email, cookie } = await signedInTraveler();
      const token = await linkFor(email);

      await confirm(token).expect(204);

      await http().get('/users/me').set('cookie', cookie).expect(401);
      await signIn(email).expect(401);
      await signIn(email, NEW_PASSWORD).expect(200);
      const again = await confirm(token, 'yet another password').expect(400);
      expect(again.body.code).toBe('RESET_LINK_INVALID');
    });

    it('US-USR-08-T22 an unknown address gets the same answer, and no email', async () => {
      const { email } = await signedInTraveler();
      const known = await ask(email).expect(204);
      const unknown = await ask('stranger@example.com').expect(204);

      expect(unknown.body).toEqual(known.body);
      await vi.waitFor(() => expect(mailsTo(email)).toHaveLength(1));
      expect(mailsTo('stranger@example.com')).toEqual([]);
    });

    it('US-USR-08-T23 the same link used many times at once changes the password once', async () => {
      const { email } = await signedInTraveler();
      const token = await linkFor(email);
      const passwords = Array.from({ length: 5 }, (_, i) => `new password number ${i}`);

      const answers = await Promise.all(passwords.map((password) => confirm(token, password)));

      expect(answers.map(({ status }) => status).sort()).toEqual([204, 400, 400, 400, 400]);
      const winner = passwords[answers.findIndex(({ status }) => status === 204)];
      await signIn(email, winner).expect(200);
    });

    it('US-USR-08-T24 asking many times at once still sends 3 emails at most', async () => {
      const { email } = await signedInTraveler();

      await Promise.all(Array.from({ length: 8 }, () => ask(email).expect(204)));

      await vi.waitFor(() => expect(mailsTo(email)).toHaveLength(3));
      await new Promise((resolve) => setTimeout(resolve, 200)); // time for a wrong 4th to appear
      expect(mailsTo(email)).toHaveLength(3);
    });

    it('US-USR-08-T25 a link in any other shape is only "not valid", and a weak password names its field', async () => {
      const { email } = await signedInTraveler();
      const token = await linkFor(email);

      for (const wrong of ['', 'x', token.slice(1), "' OR 1=1 --"]) {
        const response = await confirm(wrong).expect(400);
        expect(response.body.code).toBe('RESET_LINK_INVALID');
      }
      const weak = await confirm(token, 'short').expect(400);
      expect(weak.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        fieldErrors: { password: expect.any(String) },
      });
      await ask('not an address').expect(400);
      await confirm(token).expect(204);
    });

    it('US-USR-08-T26 the database holds only a hash, and deleting the account deletes its links', async () => {
      const { email } = await signedInTraveler();
      const token = await linkFor(email);
      const db = app.get(DataSource);
      const links = (): Promise<object[]> =>
        db.query(
          'SELECT r.* FROM password_resets r JOIN users u ON u.id = r."userId" WHERE u.email = $1',
          [email],
        );

      expect(await links()).toHaveLength(1);
      expect(JSON.stringify(await links())).not.toContain(token);
      const all = async () =>
        Number((await db.query('SELECT count(*) FROM password_resets'))[0].count);
      const before = await all();
      await db.query('DELETE FROM users WHERE email = $1', [email]);
      expect(await all()).toBe(before - 1);
    });

    it('US-USR-08-T33 an email change that overtakes a request leaves no link for the old address', async () => {
      const { email } = await signedInTraveler();
      const next = newEmail();
      const db = app.get(DataSource);
      const waiting = `SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%"users"%'`;

      await db.transaction(async (tx) => {
        // The change holds the account; the request has read the old address and waits for it.
        await tx.query('UPDATE users SET email = $2 WHERE email = $1', [email, next]);
        await ask(email).expect(204);
        await vi.waitFor(async () => expect(await db.query(waiting)).toHaveLength(1));
      });

      // A second request goes the same way, so when its email is there the first is over too.
      await linkFor(next);
      const links = 'SELECT 1 FROM password_resets r JOIN users u ON u.id = r."userId"';
      expect(await db.query(`${links} WHERE u.email = $1`, [next])).toHaveLength(1);
      expect(mailsTo(email)).toEqual([]);
    });

    it('US-USR-08-T34 a new address and the end of the open links are one step: both or neither', async () => {
      const { email, cookie } = await signedInTraveler();
      await linkFor(email);
      const next = newEmail();
      const change = () =>
        http()
          .patch('/users/me')
          .set('cookie', cookie)
          .send({ email: next, currentPassword: PASSWORD });
      const db = app.get(DataSource);
      await db.query(`CREATE FUNCTION keep_test_links() RETURNS trigger LANGUAGE plpgsql
        AS $$ BEGIN RAISE EXCEPTION 'injected fault'; END $$`);
      await db.query(`CREATE TRIGGER keep_test_links BEFORE DELETE ON password_resets
        FOR EACH ROW EXECUTE FUNCTION keep_test_links()`);
      try {
        await change().expect(500);
      } finally {
        await db.query('DROP FUNCTION keep_test_links CASCADE');
      }
      const me = await http().get('/users/me').set('cookie', cookie).expect(200);
      expect(me.body.email).toBe(email);

      await change().expect(204);
      const links = 'SELECT 1 FROM password_resets r JOIN users u ON u.id = r."userId"';
      expect(await db.query(`${links} WHERE u.email = $1`, [next])).toEqual([]);
    });

    it('US-USR-08-T27 a form on another site cannot ask for an email', async () => {
      const { email } = await signedInTraveler();
      await crossSite().post('/users/password-reset').send({ email }).expect(403);
    });
  });
  describe('US-USR-03 / US-USR-04 administrators', () => {
    const ADMIN_EMAIL = 'first.admin@example.com';

    async function signedInAdmin(): Promise<string> {
      await seedAdmin(app, { email: ADMIN_EMAIL, password: PASSWORD, name: 'First Admin' });
      const response = await signIn(ADMIN_EMAIL).expect(200);
      expect(response.body.role).toBe('ADMIN');
      return sessionCookieOf(response).split(';')[0];
    }

    it('US-USR-04-T03 the seed script creates the first administrator, and running it again is harmless', async () => {
      const first = await seedAdmin(app, { email: ADMIN_EMAIL, password: PASSWORD, name: 'Admin' });
      const again = await seedAdmin(app, { email: ADMIN_EMAIL, password: PASSWORD, name: 'Admin' });
      expect([first, again]).toContain('already-exists');
      await signedInAdmin();
    });

    it('US-USR-04-T02 a registration body with role ADMIN creates a traveler', async () => {
      const email = newEmail();
      await http()
        .post('/users/register')
        .send({ email, password: PASSWORD, name: 'Sneaky', role: 'ADMIN' })
        .expect(201);
      expect((await signIn(email).expect(200)).body.role).toBe('TRAVELER');
    });

    it('US-USR-04-T09 an administrator can create another administrator', async () => {
      const cookie = await signedInAdmin();
      const email = newEmail();
      await http()
        .post('/users/admins')
        .set('cookie', cookie)
        .send({ email, password: PASSWORD, name: 'Second Admin' })
        .expect(201);
      expect((await signIn(email).expect(200)).body.role).toBe('ADMIN');
    });

    it('US-USR-03-T01 a signed-in traveler is forbidden from administrative routes', async () => {
      const { cookie } = await signedInTraveler();
      const email = newEmail();
      const response = await http()
        .post('/users/admins')
        .set('cookie', cookie)
        .send({ email, password: PASSWORD, name: 'Nope' })
        .expect(403);
      expect(response.body.code).toBe('FORBIDDEN');
      await signIn(email).expect(401);
    });

    it('US-USR-03-T02 an anonymous request to an administrative route is unauthenticated', async () => {
      await http()
        .post('/users/admins')
        .send({ email: newEmail(), password: PASSWORD, name: 'Nope' })
        .expect(401);
    });

    it('US-USR-03-T08 who you are is checked before what you sent: an empty body still gets 401 or 403', async () => {
      const { cookie } = await signedInTraveler();
      for (const path of ['/admin/flights', '/users/admins']) {
        await http().post(path).send({}).expect(401);
        await http().post(path).set('cookie', cookie).send({}).expect(403);
      }
      for (const path of ['/bookings', '/users/me/saved-travelers']) {
        await http().post(path).send({}).expect(401);
      }
      await http().patch('/users/me/password').send({}).expect(401);
    });

    it('US-USR-03-T03 a role sent by the client is ignored; the role comes from the session', async () => {
      const { cookie } = await signedInTraveler();
      await http()
        .post('/users/admins')
        .set('cookie', `${cookie}; role=ADMIN`)
        .set('x-user-role', 'ADMIN')
        .send({ email: newEmail(), password: PASSWORD, name: 'Nope', role: 'ADMIN' })
        .expect(403);
    });
  });
  describe('NFR-SEC-04 sessions and cross-site requests', () => {
    it('NFR-SEC-04-T02 a state-changing request without the custom header is refused', async () => {
      const { email, cookie } = await signedInTraveler();

      const signInAttempt = await crossSite()
        .post('/users/sign-in')
        .send({ email, password: PASSWORD })
        .expect(403);
      expect(signInAttempt.body.code).toBe('CSRF_CHECK_FAILED');

      await crossSite()
        .patch('/users/me')
        .set('cookie', cookie)
        .send({ name: 'Changed By Attacker' })
        .expect(403);
      expect((await http().get('/users/me').set('cookie', cookie).expect(200)).body.name).toBe(
        'Test Traveler',
      );
    });

    it('NFR-SEC-04-T03 reading needs no header', async () => {
      const { cookie } = await signedInTraveler();
      await crossSite().get('/users/me').set('cookie', cookie).expect(200);
    });

    it('NFR-SEC-04-T04 activity renews the cookie for another 24 hours, matching the server session', async () => {
      const { cookie } = await signedInTraveler();
      const response = await http().get('/users/me').set('cookie', cookie).expect(200);
      const renewed = sessionCookieOf(response);
      expect(renewed).toMatch(/Max-Age=86400/);
      expect(renewed).toMatch(/;\s*HttpOnly/i);
    });
  });
  describe('S1 traceability', () => {
    it('US-USR-05-T02 signing out revokes the session on the server: a copied cookie stops working', async () => {
      const { cookie } = await signedInTraveler();
      await http().post('/users/sign-out').set('cookie', cookie).expect(204);
      await http().get('/users/me').set('cookie', cookie).expect(401);
    });

    it('US-USR-02-T02 a profile update with one invalid field saves no field at all', async () => {
      const { cookie } = await signedInTraveler();
      await http()
        .patch('/users/me')
        .set('cookie', cookie)
        .send({ name: 'Valid New Name', phone: 'not a phone' })
        .expect(400);
      expect((await http().get('/users/me').set('cookie', cookie)).body.name).toBe('Test Traveler');
    });

    it('US-USR-02-T03 a valid profile update changes the name; an email change needs the password', async () => {
      const { cookie } = await signedInTraveler();
      await http().patch('/users/me').set('cookie', cookie).send({ name: 'New Name' }).expect(204);
      const newEmail = `renamed${Date.now()}@example.com`;
      await http()
        .patch('/users/me')
        .set('cookie', cookie)
        .send({ email: newEmail, currentPassword: PASSWORD })
        .expect(204);
      expect((await http().get('/users/me').set('cookie', cookie)).body).toMatchObject({
        name: 'New Name',
        email: newEmail,
      });
    });

    it('US-USR-06-T02 a saved traveler needs a real past date of birth, like a booking passenger', async () => {
      const { cookie } = await signedInTraveler();
      for (const dateOfBirth of ['2999-01-01', '1990-02-30', '01/02/1990', '1850-01-01']) {
        const response = await http()
          .post('/users/me/saved-travelers')
          .set('cookie', cookie)
          .send({ name: 'Someone', dateOfBirth })
          .expect(400);
        expect(response.body.fieldErrors).toHaveProperty('dateOfBirth');
      }
    });

    it('US-USR-06-T05 a saved traveler is named like a booking passenger: first and last name, in letters', async () => {
      const { cookie } = await signedInTraveler();
      for (const name of ['Omar', 'Omar123 Hassan', 'R2 D2', 'Omar <b>Hassan</b>']) {
        const response = await http()
          .post('/users/me/saved-travelers')
          .set('cookie', cookie)
          .send({ name, dateOfBirth: '2000-01-01' })
          .expect(400);
        expect(response.body.fieldErrors).toHaveProperty('name');
      }
      for (const name of ['Omar Hassan', "Mary-Jane O'Neil", 'Abdel Rahman El Sayed', 'نور حسن']) {
        await http()
          .post('/users/me/saved-travelers')
          .set('cookie', cookie)
          .send({ name, dateOfBirth: '2000-01-01' })
          .expect(201);
      }
    });

    it("US-USR-06-T03 a traveler's list holds only their own saved travelers", async () => {
      const alice = await signedInTraveler();
      const bob = await signedInTraveler();
      await http()
        .post('/users/me/saved-travelers')
        .set('cookie', alice.cookie)
        .send({ name: 'Alice Child', dateOfBirth: '2015-06-01' })
        .expect(201);

      const bobs = await http().get('/users/me/saved-travelers').set('cookie', bob.cookie);
      expect(bobs.body).toEqual([]);
    });
  });
});
