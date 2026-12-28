import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import PgBoss from 'pg-boss';

export const VIDEO_PROCESS_QUEUE = 'video.process';

export interface VideoProcessPayload {
  videoId: string;
  uploadSessionId: string;
}

@Injectable()
export class VideoQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly boss: PgBoss;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    this.boss = new PgBoss({
      host: process.env.DB_HOST ?? 'db',
      port: Number(process.env.DB_PORT ?? 5432),
      user: process.env.DB_USERNAME ?? 'streamtube',
      password: process.env.DB_PASSWORD ?? 'streamtube',
      database: process.env.DB_NAME ?? 'streamtube',
      schema: 'pgboss',
    });
  }

  async onModuleInit(): Promise<void> {
    await this.boss.start();
    await this.boss.createQueue(VIDEO_PROCESS_QUEUE);
  }

  async onModuleDestroy(): Promise<void> {
    await this.boss.stop();
  }

  async enqueueInTransaction(
    payload: VideoProcessPayload,
    options: { failAfterQueue?: boolean } = {},
  ): Promise<string | null> {
    return this.dataSource.transaction(async (manager) => {
      return this.enqueueWithManager(manager, payload, options);
    });
  }

  async enqueueWithManager(
    manager: EntityManager,
    payload: VideoProcessPayload,
    options: { failAfterQueue?: boolean } = {},
  ): Promise<string | null> {
      await manager.query(
        `UPDATE videos SET processing_status = 'queued', updated_at = NOW()
         WHERE id = $1 AND processing_status = 'awaiting_upload'`,
        [payload.videoId],
      );

      const db = this.transactionDatabase(manager);
      const jobId = await this.boss.send(VIDEO_PROCESS_QUEUE, payload, {
        db,
        singletonKey: `${payload.videoId}:${payload.uploadSessionId}`,
        singletonSeconds: 3600,
        retryLimit: 3,
      });

      if (options.failAfterQueue) {
        throw new Error('simulated transaction failure');
      }
      return jobId;
  }

  async fetchJobs(limit = 10) {
    return this.boss.fetch<VideoProcessPayload>(VIDEO_PROCESS_QUEUE, {
      batchSize: limit,
    });
  }

  async work(handler: (payload: VideoProcessPayload) => Promise<void>): Promise<string> {
    return this.boss.work<VideoProcessPayload>(VIDEO_PROCESS_QUEUE, { batchSize: 1 }, async (jobs) => {
      for (const job of jobs) await handler(job.data);
    });
  }

  async deleteAllJobs(): Promise<number | null> {
    const jobs = await this.boss.fetch(VIDEO_PROCESS_QUEUE);
    await Promise.all(jobs.map((job) => this.boss.deleteJob(VIDEO_PROCESS_QUEUE, job.id)));
    return jobs.length;
  }

  private transactionDatabase(manager: EntityManager): PgBoss.Db {
    return {
      executeSql: async (text, values) => ({
        rows: await manager.query(text, values),
      }),
    };
  }
}
