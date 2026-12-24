import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager, LessThan, LessThanOrEqual, MoreThan, Not } from 'typeorm';
import { isUniqueViolation } from '../../shared/db';
import { err, ok, type Result } from '../../shared/result';
import { LoginAttemptEntity } from './login-attempt.entity';
import { PasswordResetEntity } from './password-reset.entity';
import { SavedTravelerEntity } from './saved-traveler.entity';
import { SessionEntity } from './session.entity';
import { UserEntity } from './user.entity';
import type {
  NewUserRecord,
  PasswordResetRecord,
  SavedTravelerRecord,
  SessionRecord,
  UserRecord,
  UsersRepository,
} from './users.repository';

/** PostgreSQL implementation of UsersRepository: the only file with SQL for this module's tables. */
@Injectable()
export class PgUsersRepository implements UsersRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private get db(): EntityManager {
    return this.dataSource.manager;
  }

  findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.db.findOne(UserEntity, { where: { email } });
  }

  findUserById(id: string): Promise<UserRecord | null> {
    return this.db.findOne(UserEntity, { where: { id } });
  }

  async insertUser(user: NewUserRecord): Promise<Result<string, 'EMAIL_TAKEN'>> {
    try {
      const saved = await this.db.save(UserEntity, { ...user });
      return ok(saved.id);
    } catch (error) {
      if (isUniqueViolation(error)) return err('EMAIL_TAKEN');
      throw error;
    }
  }

  async updateUser(user: UserRecord): Promise<void> {
    await this.dataSource.transaction(async (tx) => {
      const before = await lockUser(tx, user.id);
      if (before && before.email !== user.email) {
        await tx.delete(PasswordResetEntity, { userId: user.id });
      }
      await tx.update(UserEntity, { id: user.id }, { ...user });
    });
  }

  async failedAttemptsSince(email: string, since: Date): Promise<Date[]> {
    const rows = await this.db.find(LoginAttemptEntity, {
      where: { email, attemptedAt: MoreThan(since) },
      order: { attemptedAt: 'ASC' },
    });
    return rows.map((row) => row.attemptedAt);
  }

  async recordFailedAttempt(email: string, at: Date): Promise<void> {
    await this.db.insert(LoginAttemptEntity, { email, attemptedAt: at });
  }

  async deleteFailedAttempts(email: string, before?: Date): Promise<void> {
    await this.db.delete(
      LoginAttemptEntity,
      before ? { email, attemptedAt: LessThan(before) } : { email },
    );
  }

  async insertSession(session: SessionRecord): Promise<void> {
    await this.db.insert(SessionEntity, { ...session });
  }

  findSession(tokenHash: string): Promise<SessionRecord | null> {
    return this.db.findOne(SessionEntity, { where: { tokenHash } });
  }

  async updateSession(session: SessionRecord): Promise<void> {
    await this.db.update(
      SessionEntity,
      { tokenHash: session.tokenHash },
      { lastSeenAt: session.lastSeenAt, expiresAt: session.expiresAt },
    );
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.db.delete(SessionEntity, { tokenHash });
  }

  async deleteSessionsOfUser(userId: string, exceptTokenHash?: string): Promise<void> {
    await this.db.delete(
      SessionEntity,
      exceptTokenHash ? { userId, tokenHash: Not(exceptTokenHash) } : { userId },
    );
  }

  insertPasswordReset(
    reset: PasswordResetRecord,
    email: string,
    limit: { since: Date; max: number },
  ): Promise<boolean> {
    const { userId } = reset;
    return this.dataSource.transaction(async (tx) => {
      if ((await lockUser(tx, userId))?.email !== email) return false;
      // Older ones have expired and no longer count, so an account never has more than `max` rows.
      await tx.delete(PasswordResetEntity, { userId, createdAt: LessThanOrEqual(limit.since) });
      if ((await tx.countBy(PasswordResetEntity, { userId })) >= limit.max) return false;
      await tx.insert(PasswordResetEntity, { ...reset });
      return true;
    });
  }

  hasPasswordReset(tokenHash: string, now: Date): Promise<boolean> {
    return this.db.existsBy(PasswordResetEntity, { tokenHash, expiresAt: MoreThan(now) });
  }

  usePasswordReset(tokenHash: string, now: Date, passwordHash: string): Promise<boolean> {
    return this.dataSource.transaction(async (tx) => {
      const link = { tokenHash, expiresAt: MoreThan(now) };
      const reset = await tx.findOneBy(PasswordResetEntity, link);
      const user = reset && (await lockUser(tx, reset.userId));
      if (!user) return false;
      // The same link used twice at once: the second one waited for the lock and finds it gone.
      if (!(await tx.delete(PasswordResetEntity, link)).affected) return false;
      await tx.update(UserEntity, { id: user.id }, { passwordHash });
      await tx.delete(PasswordResetEntity, { userId: user.id });
      await tx.delete(SessionEntity, { userId: user.id });
      await tx.delete(LoginAttemptEntity, { email: user.email });
      return true;
    });
  }

  async deletePasswordResetsOfUser(userId: string): Promise<void> {
    await this.db.delete(PasswordResetEntity, { userId });
  }

  listSavedTravelers(ownerId: string): Promise<SavedTravelerRecord[]> {
    return this.db.find(SavedTravelerEntity, { where: { ownerId }, order: { name: 'ASC' } });
  }

  countSavedTravelers(ownerId: string): Promise<number> {
    return this.db.count(SavedTravelerEntity, { where: { ownerId } });
  }

  async findSavedTravelerOwner(id: string): Promise<string | null> {
    const traveler = await this.db.findOne(SavedTravelerEntity, {
      where: { id },
      select: { ownerId: true },
    });
    return traveler?.ownerId ?? null;
  }

  insertSavedTraveler(traveler: Omit<SavedTravelerRecord, 'id'>): Promise<SavedTravelerRecord> {
    return this.db.save(SavedTravelerEntity, { ...traveler });
  }

  async updateSavedTraveler(traveler: SavedTravelerRecord): Promise<SavedTravelerRecord | null> {
    const result = await this.db.update(
      SavedTravelerEntity,
      { id: traveler.id, ownerId: traveler.ownerId },
      { name: traveler.name, dateOfBirth: traveler.dateOfBirth },
    );
    return result.affected ? traveler : null;
  }

  async deleteSavedTraveler(ownerId: string, id: string): Promise<boolean> {
    const result = await this.db.delete(SavedTravelerEntity, { id, ownerId });
    return !!result.affected;
  }
}

/** The account, locked until the transaction ends: its address and its reset links change in turns. */
function lockUser(tx: EntityManager, id: string): Promise<UserEntity | null> {
  return tx.findOne(UserEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
}
