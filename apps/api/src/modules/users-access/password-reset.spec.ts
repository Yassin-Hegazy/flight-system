import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { MailMessage } from '../../shared/mail';
import { usersService } from './test-support';

const NOUR = { email: 'Nour@Example.com', password: 'correct horse', name: 'Nour Hassan' };
const NEW_PASSWORD = 'a brand new password';

/** The secret part of the link in an email. */
const tokenIn = (mail: MailMessage) => /#token=([\w-]+)/.exec(mail.text)?.[1] ?? '';

async function registered() {
  const parts = usersService();
  const result = await parts.service.register(NOUR);
  if (!result.ok) throw new Error(result.error);
  return { ...parts, id: result.value };
}

describe('US-USR-08 Reset a forgotten password', () => {
  it('US-USR-08-T01 the account gets one email with a link, and only the hash of the link is kept', async () => {
    const { repository, passwordReset, outbox } = await registered();

    await passwordReset.request(' NOUR@example.com ');

    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe('nour@example.com');
    const token = tokenIn(outbox[0]);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    // The token comes after "#", so the browser never sends it to a server or in a Referer.
    expect(outbox[0].text).toContain(`https://aeron.test/reset-password#token=${token}`);
    const [stored] = repository.passwordResets.values();
    expect(stored.tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  it('US-USR-08-T02 an address without an account gets no email, and the caller cannot tell', async () => {
    const { repository, passwordReset, outbox } = await registered();

    await expect(passwordReset.request('nobody@example.com')).resolves.toBeUndefined();

    expect(outbox).toEqual([]);
    expect(repository.passwordResets.size).toBe(0);
  });

  it('US-USR-08-T03 the link sets the new password once; the old password and the link stop working', async () => {
    const { service, passwordReset, outbox } = await registered();
    await passwordReset.request(NOUR.email);
    const token = tokenIn(outbox[0]);

    expect(await passwordReset.confirm(token, NEW_PASSWORD)).toEqual({ ok: true });

    expect((await service.signIn(NOUR.email, NEW_PASSWORD)).ok).toBe(true);
    expect((await service.signIn(NOUR.email, NOUR.password)).ok).toBe(false);
    expect(await passwordReset.confirm(token, 'another new password')).toEqual({
      ok: false,
      error: 'LINK_INVALID',
    });
  });

  it('US-USR-08-T04 boundary: the link works just before 30 minutes and not at 30', async () => {
    const early = await registered();
    await early.passwordReset.request(NOUR.email);
    early.clock.advanceMinutes(29.99);
    expect((await early.passwordReset.confirm(tokenIn(early.outbox[0]), NEW_PASSWORD)).ok).toBe(
      true,
    );

    const late = await registered();
    await late.passwordReset.request(NOUR.email);
    late.clock.advanceMinutes(30);
    expect(await late.passwordReset.confirm(tokenIn(late.outbox[0]), NEW_PASSWORD)).toEqual({
      ok: false,
      error: 'LINK_INVALID',
    });
    expect((await late.service.signIn(NOUR.email, NOUR.password)).ok).toBe(true);
  });

  it('US-USR-08-T05 a new password signs out every device and lifts a lockout', async () => {
    const { service, passwordReset, outbox } = await registered();
    const session = await service.signIn(NOUR.email, NOUR.password);
    if (!session.ok) throw new Error(session.error);
    for (let i = 0; i < 5; i += 1) await service.signIn(NOUR.email, 'wrong');
    expect(await service.signIn(NOUR.email, NOUR.password)).toEqual({ ok: false, error: 'LOCKED' });

    await passwordReset.request(NOUR.email);
    await passwordReset.confirm(tokenIn(outbox[0]), NEW_PASSWORD);

    expect(await service.currentUser(session.value)).toBeNull();
    expect((await service.signIn(NOUR.email, NEW_PASSWORD)).ok).toBe(true);
  });

  it('US-USR-08-T06 at most 3 emails an hour for one account, however often it is asked', async () => {
    const { clock, passwordReset, outbox } = await registered();

    for (let i = 0; i < 5; i += 1) await passwordReset.request(NOUR.email);
    expect(outbox).toHaveLength(3);

    clock.advanceMinutes(60);
    await passwordReset.request(NOUR.email);
    expect(outbox).toHaveLength(4);
  });

  it('US-USR-08-T07 every link of the hour works, and using one ends the others', async () => {
    const { passwordReset, outbox } = await registered();
    await passwordReset.request(NOUR.email);
    await passwordReset.request(NOUR.email);
    const [first, second] = outbox.map(tokenIn);
    expect(first).not.toBe(second);

    // The first email may be the one that arrives, so asking again does not end it.
    expect((await passwordReset.confirm(first, NEW_PASSWORD)).ok).toBe(true);
    expect((await passwordReset.confirm(second, NEW_PASSWORD)).ok).toBe(false);
  });

  it('US-USR-08-T08 changing the password or the email address ends the open links', async () => {
    const password = await registered();
    await password.passwordReset.request(NOUR.email);
    await password.service.changePassword(password.id, NOUR.password, NEW_PASSWORD);
    expect(
      (await password.passwordReset.confirm(tokenIn(password.outbox[0]), 'x'.repeat(12))).ok,
    ).toBe(false);

    // Whoever reads the old mailbox must not be able to take the account.
    const email = await registered();
    await email.passwordReset.request(NOUR.email);
    await email.service.updateProfile(email.id, {
      email: 'new@example.com',
      currentPassword: NOUR.password,
    });
    expect((await email.passwordReset.confirm(tokenIn(email.outbox[0]), NEW_PASSWORD)).ok).toBe(
      false,
    );
  });

  it('US-USR-08-T32 no link goes to an address the account leaves while the link is made', async () => {
    const { id, service, repository, passwordReset, outbox } = await registered();
    const find = repository.findUserByEmail.bind(repository);
    repository.findUserByEmail = async (email) => {
      const user = await find(email);
      repository.findUserByEmail = find;
      await service.updateProfile(id, {
        email: 'new@example.com',
        currentPassword: NOUR.password,
      });
      return user;
    };

    await passwordReset.request(NOUR.email);

    expect(outbox).toEqual([]);
    expect(repository.passwordResets.size).toBe(0);
  });

  it('US-USR-08-T09 a password that is too short is refused, and the link still works after it', async () => {
    const { passwordReset, outbox } = await registered();
    await passwordReset.request(NOUR.email);
    const token = tokenIn(outbox[0]);

    expect(await passwordReset.confirm(token, 'short')).toEqual({
      ok: false,
      error: 'WEAK_PASSWORD',
    });
    expect((await passwordReset.confirm(token, NEW_PASSWORD)).ok).toBe(true);
  });

  it('US-USR-08-T10 the email says how long the link lives and repeats nothing typed at registration', async () => {
    const { passwordReset, outbox } = await registered();
    await passwordReset.request(NOUR.email);

    expect(outbox[0].subject).toBe('Reset your Aeron password');
    expect(outbox[0].text).toContain('30 minutes');
    // Anyone can register someone else's address with an advert as the name.
    expect(outbox[0].text).not.toContain('Nour');
  });

  it('US-USR-08-T11 a mail service that is down does not break the request', async () => {
    const { passwordReset, transport } = await registered();
    transport.send = () => Promise.reject(new Error('unreachable'));

    await expect(passwordReset.request(NOUR.email)).resolves.toBeUndefined();
  });
});
