import type { Result } from '../../shared/result';
import type { Principal } from './users-access.domain';
import type { SavedTravelerRecord } from './users.repository';

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  phone?: string | null;
}

export interface ProfileInput {
  name?: string;
  /** Null removes the phone on file; leaving it out keeps it. */
  phone?: string | null;
  email?: string;
  currentPassword?: string;
}

export interface SavedTravelerInput {
  name: string;
  dateOfBirth: string;
}

export type SavedTraveler = SavedTravelerRecord;

export interface ProfileError {
  code: 'VALIDATION_ERROR' | 'EMAIL_TAKEN';
  fieldErrors: Record<string, string>;
}

/** The Users and Access boundary (S1 pack, section 2). */
export interface UsersApi {
  /** Self-registration: always a TRAVELER (US-USR-04 AC-2). */
  register(input: RegisterInput): Promise<Result<string, 'EMAIL_TAKEN' | 'WEAK_PASSWORD'>>;
  /** For the seed script and for administrators only (US-USR-04 AC-3). */
  createAdmin(input: RegisterInput): Promise<Result<string, 'EMAIL_TAKEN' | 'WEAK_PASSWORD'>>;
  signIn(
    email: string,
    password: string,
  ): Promise<Result<string, 'INVALID_CREDENTIALS' | 'LOCKED'>>;
  signOut(token: string): Promise<void>;
  currentUser(token: string | undefined): Promise<Principal | null>;
  /** The account's email address, or null when there is no such account: for outgoing email. */
  emailOf(userId: string): Promise<string | null>;
  /** The account's phone number, or null when none is saved: for the profile form. */
  phoneOf(userId: string): Promise<string | null>;
  updateProfile(userId: string, input: ProfileInput): Promise<Result<void, ProfileError>>;
  /** Signs out every other session of the user; the one given in keepSession stays (US-USR-07). */
  changePassword(
    userId: string,
    current: string,
    next: string,
    keepSession?: string,
  ): Promise<Result<void, 'INVALID_CURRENT' | 'WEAK_PASSWORD'>>;
  listSavedTravelers(ownerId: string): Promise<SavedTraveler[]>;
  /** Who owns a saved traveler, or null when it does not exist: the lookup WithOwnership needs. */
  savedTravelerOwner(id: string): Promise<string | null>;
  addSavedTraveler(
    ownerId: string,
    input: SavedTravelerInput,
  ): Promise<Result<SavedTraveler, 'SAVED_TRAVELER_LIMIT'>>;
  updateSavedTraveler(
    ownerId: string,
    id: string,
    input: SavedTravelerInput,
  ): Promise<Result<SavedTraveler, 'SAVED_TRAVELER_NOT_FOUND'>>;
  deleteSavedTraveler(
    ownerId: string,
    id: string,
  ): Promise<Result<void, 'SAVED_TRAVELER_NOT_FOUND'>>;
}

export const USERS_API = Symbol('USERS_API');
