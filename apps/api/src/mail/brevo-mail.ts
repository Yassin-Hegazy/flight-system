import type { MailMessage, MailTransport } from '../shared/mail';

const SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const SENDER_NAME = 'Aeron';
const TIMEOUT_MS = 10_000;

/**
 * Sends through Brevo's web API and not SMTP, because Render's free plan blocks the SMTP ports.
 * Its errors name the reason only: Brevo's own message may repeat the address, and errors are
 * logged (NFR-PRIV-01).
 */
export class BrevoMail implements MailTransport {
  constructor(
    private readonly apiKey: string,
    /** An address Brevo has verified as a sender. */
    private readonly from: string,
    private readonly ask: typeof fetch = fetch,
    private readonly timeoutMs = TIMEOUT_MS,
  ) {}

  async send({ to, subject, text }: MailMessage): Promise<void> {
    const response = await this.post({
      sender: { name: SENDER_NAME, email: this.from },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: asHtml(text),
    });
    if (response.ok) return;
    const reason = [response.status, await errorCode(response)].filter(Boolean).join(' ');
    throw new Error(`Brevo refused the email: ${reason}`);
  }

  private async post(body: object): Promise<Response> {
    try {
      return await this.ask(SEND_URL, {
        method: 'POST',
        headers: {
          'api-key': this.apiKey,
          accept: 'application/json',
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new Error(
        `Brevo could not be reached: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
  }
}

/** Brevo's short code, such as "invalid_parameter"; nothing when the answer has none. */
async function errorCode(response: Response): Promise<string | null> {
  const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
  return typeof body?.code === 'string' && /^\w{1,60}$/.test(body.code) ? body.code : null;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** The same words as the plain text: paragraphs, line breaks and links that can be clicked. */
function asHtml(text: string): string {
  return text
    .replace(/[&<>"]/g, (character) => ESCAPES[character])
    .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}">${url}</a>`)
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`)
    .join('');
}
