import { randomUUID } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { VerificationToken } from '../auth/entities/verification-token.entity';
import { createTestDataSource } from '../test/create-test-data-source';
import { CreateUsersAndChannels1775687773260 } from '../database/migrations/1775687773260-CreateUsersAndChannels';
import { CreateAuthTokens1777579850478 } from '../database/migrations/1777579850478-CreateAuthTokens';
import { CreateVideosAndUploadSessions1798053380128 } from '../database/migrations/1798053380128-CreateVideosAndUploadSessions';
import { Video } from './video.entity';
import { VideoUploadSession } from './video-upload-session.entity';
import { VideoQueueService } from './video-queue.service';

describe('Video queue (integration)', () => {
  let admin: DataSource;
  let db: DataSource;
  let videos: Repository<Video>;
  let sessions: Repository<VideoUploadSession>;
  let channel: Channel;
  let queue: VideoQueueService;
  const database = 'queue_test_' + randomUUID().replaceAll('-', '');

  beforeAll(async () => {
    admin = createTestDataSource([], { synchronize: false });
    await admin.initialize();
    await admin.query('CREATE DATABASE "' + database + '"');
    const options = admin.options;
    if (options.type !== 'postgres') throw new Error('PostgreSQL required');
    db = new DataSource({
      ...options,
      type: 'postgres',
      database,
      entities: [User, Channel, RefreshToken, VerificationToken, Video, VideoUploadSession],
      synchronize: false,
      migrations: [CreateUsersAndChannels1775687773260, CreateAuthTokens1777579850478, CreateVideosAndUploadSessions1798053380128],
    });
    await db.initialize();
    await db.runMigrations();
    videos = db.getRepository(Video);
    sessions = db.getRepository(VideoUploadSession);
    process.env.DB_NAME = database;
    queue = new VideoQueueService(db);
    await queue.onModuleInit();
  }, 60000);

  beforeEach(async () => {
    await queue.deleteAllJobs();
    await db.query('TRUNCATE video_upload_sessions, videos, channels, users CASCADE');
    const user = await db.getRepository(User).save({ email: `${randomUUID()}@example.com`, password: 'hash' });
    channel = await db.getRepository(Channel).save({ name: 'Owner', nickname: randomUUID().slice(0, 12), user_id: user.id });
  });

  afterAll(async () => {
    await queue.onModuleDestroy();
    if (db?.isInitialized) await db.destroy();
    if (admin?.isInitialized) {
      await admin.query('DROP DATABASE IF EXISTS "' + database + '"');
      await admin.destroy();
    }
    process.env.DB_NAME = 'streamtube';
  });

  async function createPayload() {
    const video = await videos.save({ channel_id: channel.id });
    const session = await sessions.save({
      video_id: video.id,
      channel_id: channel.id,
      object_key: randomUUID(),
      storage_upload_id: randomUUID(),
      idempotency_key: randomUUID(),
      declared_size_bytes: '10',
      expires_at: new Date(Date.now() + 3600000),
      status: 'completed',
    });
    return { video, payload: { videoId: video.id, uploadSessionId: session.id } };
  }

  it('commits queued transition and makes one job consumable', async () => {
    const { video, payload } = await createPayload();
    const jobId = await queue.enqueueInTransaction(payload);
    expect(jobId).toEqual(expect.any(String));
    expect((await videos.findOneByOrFail({ id: video.id })).processing_status).toBe('queued');
    const jobs = await queue.fetchJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].data).toEqual(payload);
  });

  it('rolls back both status and job when transaction fails', async () => {
    const { video, payload } = await createPayload();
    await expect(queue.enqueueInTransaction(payload, { failAfterQueue: true })).rejects.toThrow('simulated transaction failure');
    expect((await videos.findOneByOrFail({ id: video.id })).processing_status).toBe('awaiting_upload');
    expect(await queue.fetchJobs()).toHaveLength(0);
  });

  it('deduplicates the same video and session payload', async () => {
    const { payload } = await createPayload();
    const first = await queue.enqueueInTransaction(payload);
    const second = await queue.enqueueInTransaction(payload);
    expect(second).toBeNull();
    expect(await queue.fetchJobs()).toHaveLength(1);
    expect(first).toEqual(expect.any(String));
  });
});
