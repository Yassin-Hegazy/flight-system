import { ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ProfileInput, RegisterInput } from './users-access.dto';

/** The same options the app's global pipe uses for a request body (app.module.ts). */
const pipe = new ValidationPipe({ whitelist: true, transform: true });
const register = (body: object): Promise<RegisterInput> =>
  pipe.transform(
    { email: 'nour@example.com', password: 'Correct-Horse-2026', name: 'Nour Hassan', ...body },
    { type: 'body', metatype: RegisterInput },
  );
const profile = (body: object): Promise<ProfileInput> =>
  pipe.transform(body, { type: 'body', metatype: ProfileInput });

describe('US-USR-04 / US-USR-02 account fields', () => {
  it.each(['  ', '     ', ' A '])(
    'US-USR-04-T11 a name that is only spaces, or one letter, is refused: %j',
    async (name) => {
      await expect(register({ name })).rejects.toThrow();
      await expect(profile({ name })).rejects.toThrow();
    },
  );

  it('US-USR-04-T11 the spaces around a name are dropped', async () => {
    expect((await register({ name: '  Nour Hassan ' })).name).toBe('Nour Hassan');
  });

  it.each(['name', 'email'])('US-USR-02-T08 a null %s is a 400, not a crash', async (field) => {
    await expect(profile({ [field]: null })).rejects.toThrow();
    await expect(profile({})).resolves.toEqual({});
  });

  it.each([null, '', '   '])('US-USR-02-T09 an empty phone removes it: %j', async (phone) => {
    expect((await profile({ phone })).phone).toBeNull();
    expect((await register({ phone })).phone).toBeNull();
  });

  it.each(['abc', '123', 1234567890])('US-USR-02-T09 a bad phone is refused: %j', async (phone) => {
    await expect(profile({ phone })).rejects.toThrow();
  });
});
