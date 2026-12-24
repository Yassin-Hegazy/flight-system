import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAIL_TRANSPORT, type MailMessage, type MailTransport } from '../../shared/mail';
import { err, ok, type Result } from '../../shared/result';
import { CLOCK, type Clock } from '../../shared/time';
import { PASSWORD_HASHER, type PasswordHasher } from './password-hasher';
import { hashToken, newToken } from './secret-token';
import { normalizeEmail, passwordProblem } from './users-access.domain';
import { USERS_REPOSITORY, type UsersRepository } from './users.repository';

/** The website's own address, for the links in emails. */
export const WEB_URL = Symbol('WEB_URL');

const LINK_MINUTES = 30;
const LINK_MS = LINK_MINUTES * 60 * 1000;
const LINKS_PER_HOUR = 3;
const HOUR_MS = 60 * 60 * 1000;

/** Forgot password (US-USR-08): a link by email, which sets a new password once. */
@Injectable()
export class PasswordReset {
  private readonly logger = new Logger(PasswordReset.name);

  constructor(
    @Inject(USERS_REPOSITORY) private readonly repository: UsersRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(MAIL_TRANSPORT) private readonly mail: MailTransport,
    @Inject(WEB_URL) private readonly webUrl: string,
  ) {}

  /**
   * Sends a link when the address has an account. It never fails, because the route has already
   * answered by then, and it never says which it was.
   */
  async request(emailInput: string): Promise<void> {
    try {
      const user = await this.repository.findUserByEmail(normalizeEmail(emailInput));
      if (!user) return;
      const token = newToken();
      const now = this.clock.now();
      const added = await this.repository.insertPasswordReset(
        {
          tokenHash: hashToken(token),
          userId: user.id,
          createdAt: now,
          expiresAt: new Date(now.getTime() + LINK_MS),
        },
        user.email,
        { since: new Date(now.getTime() - HOUR_MS), max: LINKS_PER_HOUR },
      );
      if (added) await this.mail.send(this.email(user.email, token));
    } catch (error) {
      // Only the reason: a whole database error also holds the values it was given.
      const reason = error instanceof Error ? error.message : 'unknown error';
      this.logger.error({ reason }, 'A password reset email was not sent');
    }
  }

  /** The new password also signs out every device: a stolen one may be why it is being changed. */
  async confirm(
    token: string,
    password: string,
  ): Promise<Result<void, 'LINK_INVALID' | 'WEAK_PASSWORD'>> {
    if (passwordProblem(password)) return err('WEAK_PASSWORD');
    const tokenHash = hashToken(token);
    const now = this.clock.now();
    // Hashing a password is slow on purpose, so a made-up link is turned away before it.
    if (!(await this.repository.hasPasswordReset(tokenHash, now))) return err('LINK_INVALID');
    const passwordHash = await this.hasher.hash(password);
    return (await this.repository.usePasswordReset(tokenHash, now, passwordHash))
      ? ok(undefined)
      : err('LINK_INVALID');
  }

  /** The account's name is left out: anyone may have typed anything there with this address. */
  private email(to: string, token: string): MailMessage {
    const link = new URL('/reset-password', this.webUrl);
    // After "#" the token stays in the browser: no server, log or Referer sees it.
    link.hash = `token=${token}`;
    return {
      to,
      subject: 'Reset your Aeron password',
      text: [
        'Someone asked for a new password for the Aeron account with this email address.',
        `If it was you, choose one here. The link works once, for ${LINK_MINUTES} minutes:\n${link.href}`,
        'If it was not you, ignore this email. Your password stays as it is.',
      ].join('\n\n'),
    };
  }
}
