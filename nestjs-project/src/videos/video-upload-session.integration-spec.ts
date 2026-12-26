import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { createTestDataSource } from '../test/create-test-data-source';
import { User } from '../users/entities/user.entity';
import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { VerificationToken } from '../auth/entities/verification-token.entity';
import { Video } from './video.entity';
import { VideoUploadSession } from './video-upload-session.entity';
import { CreateUsersAndChannels1775687773260 } from '../database/migrations/1775687773260-CreateUsersAndChannels';
import { CreateAuthTokens1777579850478 } from '../database/migrations/1777579850478-CreateAuthTokens';
import { CreateVideosAndUploadSessions1798053380128 } from '../database/migrations/1798053380128-CreateVideosAndUploadSessions';
import { VideoUploadSessionService } from './video-upload-session.service';

describe('Video upload session (integration)', () => {
  let admin: DataSource; let db: DataSource; let service: VideoUploadSessionService;
  let channel: Channel; let video: Video;
  const database = 'session_test_' + randomUUID().replaceAll('-', '');
  const storage = {
    createMultipartUpload: jest.fn().mockResolvedValue('upload-id'),
    abortMultipartUpload: jest.fn().mockResolvedValue(undefined),
    listParts: jest.fn().mockResolvedValue([]),
    signPart: jest.fn().mockResolvedValue('signed-url'),
  } as any;
  beforeAll(async () => {
    admin = createTestDataSource([], { synchronize: false }); await admin.initialize();
    await admin.query('CREATE DATABASE "' + database + '"');
    const options = admin.options; if (options.type !== 'postgres') throw new Error('PostgreSQL required');
    db = new DataSource({ ...options, type: 'postgres', database, entities: [User, Channel, RefreshToken, VerificationToken, Video, VideoUploadSession], synchronize: false, migrations: [CreateUsersAndChannels1775687773260, CreateAuthTokens1777579850478, CreateVideosAndUploadSessions1798053380128] });
    await db.initialize(); await db.runMigrations();
    process.env.DB_NAME = database;
    service = new VideoUploadSessionService(db.getRepository(Video), db.getRepository(VideoUploadSession), storage, db);
  }, 60000);
  beforeEach(async () => {
    jest.clearAllMocks();
    await db.query('TRUNCATE video_upload_sessions, videos, channels, users CASCADE');
    const user = await db.getRepository(User).save({ email: `${randomUUID()}@example.com`, password: 'hash' });
    channel = await db.getRepository(Channel).save({ name: 'Owner', nickname: randomUUID().slice(0, 12), user_id: user.id });
    video = await db.getRepository(Video).save({ channel_id: channel.id });
  });
  afterAll(async () => { if (db?.isInitialized) await db.destroy(); if (admin?.isInitialized) { await admin.query('DROP DATABASE IF EXISTS "' + database + '"'); await admin.destroy(); } process.env.DB_NAME = 'streamtube'; });

  it('is idempotent under concurrent starts and keeps one active session', async () => {
    const input = { videoId: video.id, idempotencyKey: 'request-1', declaredSizeBytes: 10, contentType: 'video/mp4' };
    const results = await Promise.allSettled([service.start(channel.id, input), service.start(channel.id, input)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
    expect(await db.getRepository(VideoUploadSession).count()).toBe(1);
  });

  it('expires and cancels sessions by aborting incomplete storage uploads', async () => {
    const session = await service.start(channel.id, { videoId: video.id, idempotencyKey: 'request-2', declaredSizeBytes: 10, contentType: 'video/mp4', expiresInSeconds: -1 });
    await expect(service.resume(channel.id, session.id)).rejects.toThrow('not resumable');
    await service.cancel(channel.id, session.id);
    expect(storage.abortMultipartUpload).toHaveBeenCalled();
    expect((await db.getRepository(VideoUploadSession).findOneByOrFail({ id: session.id })).status).toBe('expired');
  });
});
