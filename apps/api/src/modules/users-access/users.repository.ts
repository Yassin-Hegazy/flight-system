import type { Result } from '../../shared/result';
import type { UserRole } from './users-access.domain';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  phone: string | null;
  role: UserRole;
}

export type NewUserRecord = Omit<UserRecord, 'id'>;

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}

export interface PasswordResetRecord {
  tokenHash: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface SavedTravelerRecord {
  id: string;
  ownerId: string;
  name: string;
  dateOfBirth: string;
}

/**
 * Everything Users and Access needs from storage. PgUsersRepository is the
 * only file with SQL for this module's tables; InMemoryUsersRepository replaces it in unit tests.
 */
export interface UsersRepository {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  /** The unique email constraint decides a race between two sign-ups, not a prior lookup. */
  insertUser(user: NewUserRecord): Promise<Result<string, 'EMAIL_TAKEN'>>;
  /** A new email address also ends the open reset links, in one step: they went to the old one. */
  updateUser(user: UserRecord): Promise<void>;

  /** Failed sign-in times for an email since a given instant, oldest first. */
  failedAttemptsSince(email: string, since: Date): Promise<Date[]>;
  recordFailedAttempt(email: string, at: Date): Promise<void>;
  /** Deletes an email's failed attempts, all of them or only those before a given instant. */
  deleteFailedAttempts(email: string, before?: Date): Promise<void>;

  insertSession(session: SessionRecord): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  updateSession(session: SessionRecord): Promise<void>;
  deleteSession(tokenHash: string): Promise<void>;
  /** Deletes all of a user's sessions except the one with exceptTokenHash, if given. */
  deleteSessionsOfUser(userId: string, exceptTokenHash?: string): Promise<void>;

  /**
   * Adds a reset link, unless the account already got `max` of them after `since` or its address is
   * no longer `email`; returns whether it was added. Two requests at once cannot both take the last
   * place, and an address that changes meanwhile gets no link.
   */
  insertPasswordReset(
    reset: PasswordResetRecord,
    email: string,
    limit: { since: Date; max: number },
  ): Promise<boolean>;
  /** Whether this link exists and has not expired. */
  hasPasswordReset(tokenHash: string, now: Date): Promise<boolean>;
  /**
   * Uses a link, all or nothing: the account gets the new password hash and loses its sessions,
   * failed sign-ins and every reset link. False when the link was used, has expired or never was.
   */
  usePasswordReset(tokenHash: string, now: Date, passwordHash: string): Promise<boolean>;
  deletePasswordResetsOfUser(userId: string): Promise<void>;

  listSavedTravelers(ownerId: string): Promise<SavedTravelerRecord[]>;
  countSavedTravelers(ownerId: string): Promise<number>;
  /** The user a saved traveler belongs to, or null when there is no such traveler. */
  findSavedTravelerOwner(id: string): Promise<string | null>;
  insertSavedTraveler(traveler: Omit<SavedTravelerRecord, 'id'>): Promise<SavedTravelerRecord>;
  /** Updates the traveler only if it belongs to ownerId; returns null when it does not. */
  updateSavedTraveler(traveler: SavedTravelerRecord): Promise<SavedTravelerRecord | null>;
  /** Deletes the traveler only if it belongs to ownerId; returns whether anything was deleted. */
  deleteSavedTraveler(ownerId: string, id: string): Promise<boolean>;
}

export const USERS_REPOSITORY = Symbol('USERS_REPOSITORY');
