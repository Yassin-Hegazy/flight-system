import { createHash, randomBytes } from 'node:crypto';

/** A random secret for a session cookie or a reset link. It is given out once and never stored. */
export const newToken = (): string => randomBytes(32).toString('base64url');

/** What is stored in its place, so reading the database is not enough to use one. */
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
