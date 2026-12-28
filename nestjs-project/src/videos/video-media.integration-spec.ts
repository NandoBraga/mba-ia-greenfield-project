import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { createTestDataSource } from '../test/create-test-data-source';
import { User } from '../users/entities/user.entity'; import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity'; import { VerificationToken } from '../auth/entities/verification-token.entity';
import { Video } from './video.entity'; import { VideoUploadSession } from './video-upload-session.entity';
import { CreateUsersAndChannels1775687773260 } from '../database/migrations/1775687773260-CreateUsersAndChannels';
import { CreateAuthTokens1777579850478 } from '../database/migrations/1777579850478-CreateAuthTokens';
import { CreateVideosAndUploadSessions1798053380128 } from '../database/migrations/1798053380128-CreateVideosAndUploadSessions';
import { VideoMediaService } from './video-media.service';

describe('Video media access (integration)', () => {
  let admin: DataSource; let db: DataSource; let service: VideoMediaService; let channel: Channel; let video: Video;
  const database = 'media_test_' + randomUUID().replaceAll('-', '');
  const storage = { signRead: jest.fn().mockResolvedValue('signed-url'), getObject: jest.fn().mockResolvedValue({ ContentRange: 'bytes 0-9/10', Body: 'stream' }) } as any;
  beforeAll(async () => { admin = createTestDataSource([], { synchronize: false }); await admin.initialize(); await admin.query('CREATE DATABASE "' + database + '"'); const options = admin.options; if (options.type !== 'postgres') throw new Error('PostgreSQL required'); db = new DataSource({ ...options, type: 'postgres', database, entities: [User, Channel, RefreshToken, VerificationToken, Video, VideoUploadSession], synchronize: false, migrations: [CreateUsersAndChannels1775687773260, CreateAuthTokens1777579850478, CreateVideosAndUploadSessions1798053380128] }); await db.initialize(); await db.runMigrations(); service = new VideoMediaService(db.getRepository(Video), storage); });
  beforeEach(async () => { jest.clearAllMocks(); await db.query('TRUNCATE video_upload_sessions, videos, channels, users CASCADE'); const user = await db.getRepository(User).save({ email: `${randomUUID()}@example.com`, password: 'hash' }); channel = await db.getRepository(Channel).save({ name: 'Owner', nickname: randomUUID().slice(0, 12), user_id: user.id }); video = await db.getRepository(Video).save({ channel_id: channel.id, original_object_key: 'original', playback_object_key: 'playback', thumbnail_object_key: 'thumb', processing_status: 'ready' }); });
  afterAll(async () => { if (db?.isInitialized) await db.destroy(); if (admin?.isInitialized) { await admin.query('DROP DATABASE IF EXISTS "' + database + '"'); await admin.destroy(); } });
  it('returns a signed download and forwards a range request', async () => { await expect(service.signOriginalDownload(channel.id, video.id)).resolves.toBe('signed-url'); await expect(service.getPlaybackRange(channel.id, video.id, 'bytes=0-9')).resolves.toMatchObject({ ContentRange: 'bytes 0-9/10' }); expect(storage.getObject).toHaveBeenCalledWith('playback', 'bytes=0-9'); });
  it('keeps draft metadata private', async () => { await db.getRepository(Video).update(video.id, { processing_status: 'awaiting_upload', original_object_key: null }); await expect(service.getVideo(channel.id, video.id)).rejects.toThrow('not available'); expect(storage.signRead).not.toHaveBeenCalled(); });
});
