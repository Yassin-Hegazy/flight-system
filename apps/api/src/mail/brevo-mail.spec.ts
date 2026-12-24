import { describe, expect, it, vi } from 'vitest';
import { BrevoMail } from './brevo-mail';

const KEY = 'xkeysib-secret';
const MESSAGE = {
  to: 'nour@example.com',
  subject: 'Reset your Aeron password',
  text: 'Open <this> & go:\nhttps://aeron.test/reset-password#token=abc-_1\n\nThen sign in.',
};

/** A Brevo that answers what the test says, and remembers what it was asked. */
function brevo(status: number, body: unknown = { messageId: '<1@brevo>' }) {
  const ask = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  return { ask, mail: new BrevoMail(KEY, 'aeron@example.com', ask) };
}

describe('US-USR-08 email through Brevo', () => {
  it('US-USR-08-T12 sends one message the way the Brevo API asks for it', async () => {
    const { ask, mail } = brevo(201);

    await mail.send(MESSAGE);

    expect(ask).toHaveBeenCalledTimes(1);
    const [url, init] = ask.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({ 'api-key': KEY, 'content-type': 'application/json' });
    expect(JSON.parse(init?.body as string)).toEqual({
      sender: { name: 'Aeron', email: 'aeron@example.com' },
      to: [{ email: 'nour@example.com' }],
      subject: MESSAGE.subject,
      textContent: MESSAGE.text,
      htmlContent:
        '<p>Open &lt;this&gt; &amp; go:<br>' +
        '<a href="https://aeron.test/reset-password#token=abc-_1">https://aeron.test/reset-password#token=abc-_1</a></p>' +
        '<p>Then sign in.</p>',
    });
  });

  it('US-USR-08-T13 a refusal is an error that names the reason, never the address or the key', async () => {
    const { mail } = brevo(400, {
      code: 'invalid_parameter',
      message: 'nour@example.com is not valid',
    });

    const failure = await mail.send(MESSAGE).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe('Brevo refused the email: 400 invalid_parameter');
  });

  it('US-USR-08-T14 a refusal without a readable body still names the status', async () => {
    const mail = new BrevoMail(KEY, 'aeron@example.com', () =>
      Promise.resolve(new Response('<html>nour@example.com</html>', { status: 502 })),
    );

    await expect(mail.send(MESSAGE)).rejects.toThrow(/^Brevo refused the email: 502$/);
  });

  it('US-USR-08-T15 gives up on a Brevo that does not answer', async () => {
    const mail = new BrevoMail(
      KEY,
      'aeron@example.com',
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
        }),
      20,
    );

    await expect(mail.send(MESSAGE)).rejects.toThrow('Brevo could not be reached: TimeoutError');
  });
});
