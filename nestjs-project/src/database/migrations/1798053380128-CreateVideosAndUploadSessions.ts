import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateVideosAndUploadSessions1798053380128 implements MigrationInterface {
  name = 'CreateVideosAndUploadSessions1798053380128';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."video_upload_sessions_status_enum" AS ENUM('initiated', 'completing', 'completed', 'cancelled', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TABLE "video_upload_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "video_id" uuid NOT NULL, "channel_id" uuid NOT NULL, "object_key" text NOT NULL, "storage_upload_id" text NOT NULL, "idempotency_key" text NOT NULL, "declared_size_bytes" bigint NOT NULL, "status" "public"."video_upload_sessions_status_enum" NOT NULL DEFAULT 'initiated', "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_f864a04977b08102d12e7fdad6c" UNIQUE ("object_key"), CONSTRAINT "CHK_upload_size" CHECK ("declared_size_bytes" > 0 AND "declared_size_bytes" <= 10000000000), CONSTRAINT "PK_5a2a42f1ce605d933b96cda5f9f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_upload_active_video" ON "video_upload_sessions" ("video_id") WHERE status IN ('initiated', 'completing')`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_upload_channel_idempotency" ON "video_upload_sessions" ("channel_id", "idempotency_key") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."videos_publication_status_enum" AS ENUM('draft')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."videos_processing_status_enum" AS ENUM('awaiting_upload', 'queued', 'processing', 'ready', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TABLE "videos" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "channel_id" uuid NOT NULL, "publication_status" "public"."videos_publication_status_enum" NOT NULL DEFAULT 'draft', "processing_status" "public"."videos_processing_status_enum" NOT NULL DEFAULT 'awaiting_upload', "original_object_key" text, "playback_object_key" text, "thumbnail_object_key" text, "duration_ms" bigint, "metadata" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_a324a81e78c0283a9e4c22e5ade" UNIQUE ("original_object_key"), CONSTRAINT "PK_e4c86c0cf95aff16e9fb8220f6b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_video_channel" ON "videos" ("id", "channel_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" ADD CONSTRAINT "FK_076cba104e0eb958be25256665b" FOREIGN KEY ("video_id", "channel_id") REFERENCES "videos"("id","channel_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "videos" ADD CONSTRAINT "FK_023a8e4f3f1a34ff3d8ca04a4cc" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "videos" DROP CONSTRAINT "FK_023a8e4f3f1a34ff3d8ca04a4cc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" DROP CONSTRAINT "FK_076cba104e0eb958be25256665b"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_video_channel"`);
    await queryRunner.query(`DROP TABLE "videos"`);
    await queryRunner.query(
      `DROP TYPE "public"."videos_processing_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."videos_publication_status_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_upload_channel_idempotency"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_upload_active_video"`);
    await queryRunner.query(`DROP TABLE "video_upload_sessions"`);
    await queryRunner.query(
      `DROP TYPE "public"."video_upload_sessions_status_enum"`,
    );
  }
}
