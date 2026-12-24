import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Links to choose a new password (PasswordResetEntity): only the hash of each link is kept. */
export class PasswordResets1795219200000 implements MigrationInterface {
  name = 'PasswordResets1795219200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "password_resets" (
        "tokenHash" character varying(64) NOT NULL,
        "userId" uuid NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_password_resets" PRIMARY KEY ("tokenHash"),
        CONSTRAINT "FK_password_resets_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_password_resets_user" ON "password_resets" ("userId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "password_resets"`);
  }
}
