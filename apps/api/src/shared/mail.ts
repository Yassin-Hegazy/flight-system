export interface MailMessage {
  to: string;
  subject: string;
  /** Plain text. A blank line starts a new paragraph, and an address becomes a link. */
  text: string;
}

/**
 * Adapter: how an email leaves the app. mail/mail.module.ts chooses between Brevo and
 * LocalMailCatcher, which really sends nothing; another service would be another implementation,
 * with no change to the code that writes the emails.
 */
export interface MailTransport {
  send(message: MailMessage): Promise<void>;
}

export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');
