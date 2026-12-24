import { describe, expect, it } from 'vitest';
import { LogLevel, NodeEnv, validateEnv } from './env';

const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';

describe('validateEnv', () => {
  it('converts values read from the environment (always strings) to their types', () => {
    const env = validateEnv({ DATABASE_URL, PORT: '4000', LOG_LEVEL: 'debug' });

    expect(env.PORT).toBe(4000);
    expect(env.LOG_LEVEL).toBe(LogLevel.Debug);
  });

  it('applies defaults for optional variables', () => {
    const env = validateEnv({ DATABASE_URL });

    expect(env.PORT).toBe(3001);
    expect(env.NODE_ENV).toBe(NodeEnv.Development);
    expect(env.LOG_LEVEL).toBe(LogLevel.Info);
  });

  it('fails when DATABASE_URL is missing', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });

  it('fails when PORT is not a valid port number', () => {
    expect(() => validateEnv({ DATABASE_URL, PORT: '70000' })).toThrow(/PORT/);
  });

  it('NFR-SEC-05-T05 requests are limited in production, and elsewhere only when asked for', () => {
    const live = { DATABASE_URL, NODE_ENV: 'production' };

    expect(validateEnv(live).REQUEST_LIMITS).toBe('on');
    expect(validateEnv({ DATABASE_URL }).REQUEST_LIMITS).toBe('off');
    expect(validateEnv({ DATABASE_URL, REQUEST_LIMITS: 'on' }).REQUEST_LIMITS).toBe('on');
    expect(validateEnv({ ...live, REQUEST_LIMITS: 'off' }).REQUEST_LIMITS).toBe('off');
    expect(() => validateEnv({ ...live, REQUEST_LIMITS: 'maybe' })).toThrow(/REQUEST_LIMITS/);
  });

  it('US-USR-08-T18 email is off by default, and an empty value counts as not set', () => {
    const env = validateEnv({ DATABASE_URL, BREVO_API_KEY: '', MAIL_FROM: '', WEB_URL: '' });

    expect(env.BREVO_API_KEY).toBeUndefined();
    expect(env.MAIL_FROM).toBeUndefined();
    expect(env.WEB_URL).toBe('http://localhost:3000');
  });

  it('US-USR-08-T19 a Brevo key needs the address the emails come from', () => {
    const key = { DATABASE_URL, BREVO_API_KEY: 'key' };

    expect(() => validateEnv(key)).toThrow(/MAIL_FROM/);
    expect(() => validateEnv({ ...key, MAIL_FROM: 'not an address' })).toThrow(/MAIL_FROM/);
    expect(validateEnv({ ...key, MAIL_FROM: 'a@example.com' }).MAIL_FROM).toBe('a@example.com');
  });

  it('US-USR-08-T20 in production, emails need the real address of the website for their links', () => {
    const live = {
      DATABASE_URL,
      NODE_ENV: 'production',
      BREVO_API_KEY: 'key',
      MAIL_FROM: 'a@example.com',
    };

    expect(() => validateEnv(live)).toThrow(/WEB_URL/);
    expect(() => validateEnv({ ...live, WEB_URL: 'aeron.test' })).toThrow(/WEB_URL/);
    expect(validateEnv({ ...live, WEB_URL: 'https://aeron.test' }).WEB_URL).toBe(
      'https://aeron.test',
    );
  });
});
