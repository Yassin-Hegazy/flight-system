import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { UserEntity } from './user.entity';

/** A link sent to someone who forgot their password (US-USR-08). */
@Entity('password_resets')
export class PasswordResetEntity {
  /** SHA-256 of the random token; the token itself is only ever in the email. */
  @PrimaryColumn({ length: 64, primaryKeyConstraintName: 'PK_password_resets' })
  tokenHash!: string;

  @Column('uuid')
  @Index('IDX_password_resets_user')
  userId!: string;

  @Column({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_password_resets_user' })
  user?: UserEntity;
}
