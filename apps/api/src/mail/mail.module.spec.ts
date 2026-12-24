import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateEnv } from '../config/env';
import { BrevoMail } from './brevo-mail';
import { LocalMailCatcher } from './local-mail-catcher';
import { mailTransport } from './mail.module';

const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
const WEB_URL = 'https://aeron.test';

describe('US-USR-08 which way email leaves', () => {
  afterEach(() => vi.restoreAllMocks());

  it('US-USR-08-T16 Brevo when there is a key, otherwise nothing is really sent', () => {
    const withKey = { BREVO_API_KEY: 'key', MAIL_FROM: 'aeron@example.com' };

    expect(mailTransport(validateEnv({ DATABASE_URL, ...withKey }))).toBeInstanceOf(BrevoMail);
    expect(mailTransport(validateEnv({ DATABASE_URL }))).toBeInstanceOf(LocalMailCatcher);
  });

  it('US-USR-08-T17 production without a key says at startup that no email will leave', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    mailTransport(validateEnv({ DATABASE_URL, WEB_URL }));
    expect(warn).not.toHaveBeenCalled();

    mailTransport(validateEnv({ DATABASE_URL, WEB_URL, NODE_ENV: 'production' }));
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
