import { randomUUID } from 'node:crypto';
import { err, ok, type Result } from '../../shared/result';
import type {
  NewUserRecord,
  PasswordResetRecord,
  SavedTravelerRecord,
  SessionRecord,
  UserRecord,
  UsersRepository,
} from './users.repository';

/** In-memory stand-in for PgUsersRepository, so access rules are unit-tested without a database. */
export class InMemoryUsersRepository implements UsersRepository {
  readonly users = new Map<string, UserRecord>();
  readonly sessions = new Map<string, SessionRecord>();
  readonly attempts: { email: string; at: Date }[] = [];
  readonly passwordResets = new Map<string, PasswordResetRecord>();
  readonly travelers = new Map<string, SavedTravelerRecord>();

  findUserByEmail(email: string): Promise<UserRecord | null> {
    const user = [...this.users.values()].find((candidate) => candidate.email === email);
    return Promise.resolve(user ? { ...user } : null);
  }

  findUserById(id: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    return Promise.resolve(user ? { ...user } : null);
  }

  insertUser(user: NewUserRecord): Promise<Result<string, 'EMAIL_TAKEN'>> {
    if ([...this.users.values()].some((existing) => existing.email === user.email)) {
      return Promise.resolve(err('EMAIL_TAKEN'));
    }
    const id = randomUUID();
    this.users.set(id, { ...user, id });
    return Promise.resolve(ok(id));
  }

  async updateUser(user: UserRecord): Promise<void> {
    if (this.users.get(user.id)?.email !== user.email) {
      await this.deletePasswordResetsOfUser(user.id);
    }
    this.users.set(user.id, { ...user });
  }

  failedAttemptsSince(email: string, since: Date): Promise<Date[]> {
    return Promise.resolve(
      this.attempts
        .filter((attempt) => attempt.email === email && attempt.at > since)
        .map((attempt) => attempt.at)
        .sort((a, b) => a.getTime() - b.getTime()),
    );
  }

  recordFailedAttempt(email: string, at: Date): Promise<void> {
    this.attempts.push({ email, at });
    return Promise.resolve();
  }

  deleteFailedAttempts(email: string, before?: Date): Promise<void> {
    const keep = this.attempts.filter(
      (attempt) => attempt.email !== email || (before !== undefined && attempt.at >= before),
    );
    this.attempts.splice(0, this.attempts.length, ...keep);
    return Promise.resolve();
  }

  insertSession(session: SessionRecord): Promise<void> {
    this.sessions.set(session.tokenHash, { ...session });
    return Promise.resolve();
  }

  findSession(tokenHash: string): Promise<SessionRecord | null> {
    const session = this.sessions.get(tokenHash);
    return Promise.resolve(session ? { ...session } : null);
  }

  updateSession(session: SessionRecord): Promise<void> {
    if (this.sessions.has(session.tokenHash)) this.sessions.set(session.tokenHash, { ...session });
    return Promise.resolve();
  }

  deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
    return Promise.resolve();
  }

  deleteSessionsOfUser(userId: string, exceptTokenHash?: string): Promise<void> {
    for (const [hash, session] of this.sessions) {
      if (session.userId === userId && hash !== exceptTokenHash) this.sessions.delete(hash);
    }
    return Promise.resolve();
  }

  insertPasswordReset(
    reset: PasswordResetRecord,
    email: string,
    limit: { since: Date; max: number },
  ): Promise<boolean> {
    if (this.users.get(reset.userId)?.email !== email) return Promise.resolve(false);
    const recent = [...this.passwordResets.values()].filter(
      ({ userId, createdAt }) => userId === reset.userId && createdAt > limit.since,
    );
    if (recent.length >= limit.max) return Promise.resolve(false);
    this.passwordResets.set(reset.tokenHash, { ...reset });
    return Promise.resolve(true);
  }

  hasPasswordReset(tokenHash: string, now: Date): Promise<boolean> {
    const reset = this.passwordResets.get(tokenHash);
    return Promise.resolve(reset !== undefined && reset.expiresAt > now);
  }

  async usePasswordReset(tokenHash: string, now: Date, passwordHash: string): Promise<boolean> {
    const reset = this.passwordResets.get(tokenHash);
    const user = reset && reset.expiresAt > now ? this.users.get(reset.userId) : undefined;
    if (!user) return false;
    this.users.set(user.id, { ...user, passwordHash });
    await this.deletePasswordResetsOfUser(user.id);
    await this.deleteSessionsOfUser(user.id);
    await this.deleteFailedAttempts(user.email);
    return true;
  }

  deletePasswordResetsOfUser(userId: string): Promise<void> {
    for (const [hash, reset] of this.passwordResets) {
      if (reset.userId === userId) this.passwordResets.delete(hash);
    }
    return Promise.resolve();
  }

  listSavedTravelers(ownerId: string): Promise<SavedTravelerRecord[]> {
    return Promise.resolve(
      [...this.travelers.values()]
        .filter((traveler) => traveler.ownerId === ownerId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  countSavedTravelers(ownerId: string): Promise<number> {
    return Promise.resolve(
      [...this.travelers.values()].filter((traveler) => traveler.ownerId === ownerId).length,
    );
  }

  findSavedTravelerOwner(id: string): Promise<string | null> {
    return Promise.resolve(this.travelers.get(id)?.ownerId ?? null);
  }

  insertSavedTraveler(traveler: Omit<SavedTravelerRecord, 'id'>): Promise<SavedTravelerRecord> {
    const saved = { ...traveler, id: randomUUID() };
    this.travelers.set(saved.id, saved);
    return Promise.resolve({ ...saved });
  }

  updateSavedTraveler(traveler: SavedTravelerRecord): Promise<SavedTravelerRecord | null> {
    const existing = this.travelers.get(traveler.id);
    if (!existing || existing.ownerId !== traveler.ownerId) return Promise.resolve(null);
    this.travelers.set(traveler.id, { ...traveler });
    return Promise.resolve({ ...traveler });
  }

  deleteSavedTraveler(ownerId: string, id: string): Promise<boolean> {
    const existing = this.travelers.get(id);
    if (!existing || existing.ownerId !== ownerId) return Promise.resolve(false);
    this.travelers.delete(id);
    return Promise.resolve(true);
  }
}
