import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { createTestDataSource } from '../test/create-test-data-source';
import { User } from '../users/entities/user.entity'; import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity'; import { VerificationToken } from '../auth/entities/verification-token.entity';
import { Video } from './video.entity'; import { VideoUploadSession } from './video-upload-session.entity';
import { CreateUsersAndChannels1775687773260 } from '../database/migrations/1775687773260-CreateUsersAndChannels';
import { CreateAuthTokens1777579850478 } from '../database/migrations/1777579850478-CreateAuthTokens';
import { CreateVideosAndUploadSessions1798053380128 } from '../database/migrations/1798053380128-CreateVideosAndUploadSessions';
import { VideoUploadCompletionService } from './video-upload-completion.service';

describe('Video upload completion (integration)', () => {
  let admin: DataSource; let db: DataSource; let service: VideoUploadCompletionService; let channel: Channel; let video: Video;
  const database = 'complete_test_' + randomUUID().replaceAll('-', '');
  const storage = { listParts: jest.fn(), completeMultipartUpload: jest.fn() } as any;
  const queue = { enqueueWithManager: jest.fn() } as any;
  beforeAll(async () => { admin = createTestDataSource([], { synchronize: false }); await admin.initialize(); await admin.query('CREATE DATABASE "' + database + '"'); const options = admin.options; if (options.type !== 'postgres') throw new Error('PostgreSQL required'); db = new DataSource({ ...options, type: 'postgres', database, entities: [User, Channel, RefreshToken, VerificationToken, Video, VideoUploadSession], synchronize: false, migrations: [CreateUsersAndChannels1775687773260, CreateAuthTokens1777579850478, CreateVideosAndUploadSessions1798053380128] }); await db.initialize(); await db.runMigrations(); service = new VideoUploadCompletionService(db.getRepository(Video), db.getRepository(VideoUploadSession), storage, queue, db); }, 60000);
  beforeEach(async () => { jest.clearAllMocks(); await db.query('TRUNCATE video_upload_sessions, videos, channels, users CASCADE'); const user = await db.getRepository(User).save({ email: `${randomUUID()}@example.com`, password: 'hash' }); channel = await db.getRepository(Channel).save({ name: 'Owner', nickname: randomUUID().slice(0, 12), user_id: user.id }); video = await db.getRepository(Video).save({ channel_id: channel.id }); await db.getRepository(VideoUploadSession).save({ video_id: video.id, channel_id: channel.id, object_key: 'original-key', storage_upload_id: 'upload-id', idempotency_key: randomUUID(), declared_size_bytes: '10', expires_at: new Date(Date.now() + 3600000), status: 'initiated' }); });
  afterAll(async () => { if (db?.isInitialized) await db.destroy(); if (admin?.isInitialized) { await admin.query('DROP DATABASE IF EXISTS "' + database + '"'); await admin.destroy(); } });
  it('does not expose an oversized object to the worker', async () => { const session = await db.getRepository(VideoUploadSession).findOneByOrFail({ video_id: video.id }); storage.listParts.mockResolvedValue([{ PartNumber: 1, ETag: 'etag', Size: 11 }]); await expect(service.complete(channel.id, session.id, { parts: [{ partNumber: 1, etag: 'etag' }] })).rejects.toThrow('size mismatch'); expect(storage.completeMultipartUpload).not.toHaveBeenCalled(); expect(queue.enqueueWithManager).not.toHaveBeenCalled(); });
  it('publishes one processing job on successful completion', async () => { const session = await db.getRepository(VideoUploadSession).findOneByOrFail({ video_id: video.id }); storage.listParts.mockResolvedValue([{ PartNumber: 1, ETag: 'etag', Size: 10 }]); await service.complete(channel.id, session.id, { parts: [{ partNumber: 1, etag: 'etag' }] }); expect((await db.getRepository(VideoUploadSession).findOneByOrFail({ id: session.id })).status).toBe('completed'); expect(queue.enqueueWithManager).toHaveBeenCalledTimes(1); });
});
