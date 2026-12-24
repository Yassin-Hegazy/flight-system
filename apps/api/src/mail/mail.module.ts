import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Env, NodeEnv } from '../config/env';
import { MAIL_TRANSPORT, type MailTransport } from '../shared/mail';
import { BrevoMail } from './brevo-mail';
import { LocalMailCatcher } from './local-mail-catcher';

type MailSettings = Pick<Env, 'BREVO_API_KEY' | 'MAIL_FROM' | 'NODE_ENV'>;

/** Brevo when it has a key; otherwise emails stay in this program's memory. */
export function mailTransport(env: MailSettings): MailTransport {
  if (env.BREVO_API_KEY && env.MAIL_FROM) return new BrevoMail(env.BREVO_API_KEY, env.MAIL_FROM);
  if (env.NODE_ENV === NodeEnv.Production) {
    new Logger('Mail').warn('BREVO_API_KEY is not set: no email will really be sent.');
  }
  return new LocalMailCatcher();
}

/** The one way out for email, shared by every module that writes one. */
@Global()
@Module({
  providers: [
    {
      provide: MAIL_TRANSPORT,
      useFactory: (config: ConfigService<Env, true>) =>
        mailTransport({
          BREVO_API_KEY: config.get('BREVO_API_KEY', { infer: true }),
          MAIL_FROM: config.get('MAIL_FROM', { infer: true }),
          NODE_ENV: config.get('NODE_ENV', { infer: true }),
        }),
      inject: [ConfigService],
    },
  ],
  exports: [MAIL_TRANSPORT],
})
export class MailModule {}
