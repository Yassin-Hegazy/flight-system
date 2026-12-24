import { Throttle } from '@nestjs/throttler';

/** Longer than any real address; anything else is not worth remembering. */
const MAX_ADDRESS = 45;

interface Incoming {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}

/**
 * Who a request counts for. Visitors reach the API through the website's host, so the connection
 * itself is always the host's; the address it forwards first is the visitor's. Someone who calls
 * the API directly can write anything there, so this stops a runaway script, not an attacker.
 */
export function visitorOf(request: Incoming): string {
  const forwarded = request.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0].trim();
  return first && first.length <= MAX_ADDRESS ? first : (request.ip ?? 'unknown');
}

/** A tighter limit for one route: how often one visitor may call it in a minute (NFR-SEC-05). */
export const AtMostPerMinute = (limit: number) => Throttle({ route: { limit } });
