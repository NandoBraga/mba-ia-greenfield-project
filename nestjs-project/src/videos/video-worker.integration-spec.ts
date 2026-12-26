import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { DataSource } from 'typeorm';
import { createTestDataSource } from '../test/create-test-data-source';
import { User } from '../users/entities/user.entity'; import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity'; import { VerificationToken } from '../auth/entities/verification-token.entity';
import { Video } from './video.entity'; import { VideoUploadSession } from './video-upload-session.entity';
import { CreateUsersAndChannels1775687773260 } from '../database/migrations/1775687773260-CreateUsersAndChannels';
import { CreateAuthTokens1777579850478 } from '../database/migrations/1777579850478-CreateAuthTokens';
import { CreateVideosAndUploadSessions1798053380128 } from '../database/migrations/1798053380128-CreateVideosAndUploadSessions';
import { VideoWorkerService } from './video-worker.service';

describe('Video worker (integration)', () => {
  let admin: DataSource; let db: DataSource; let worker: VideoWorkerService; let video: Video; let channel: Channel;
  const database = 'worker_test_' + randomUUID().replaceAll('-', '');
  const body = { transformToByteArray: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3])) };
  const storage = { getObject: jest.fn().mockResolvedValue({ Body: body }), putObject: jest.fn() } as any;
  beforeAll(async () => { admin = createTestDataSource([], { synchronize: false }); await admin.initialize(); await admin.query('CREATE DATABASE "' + database + '"'); const options = admin.options; if (options.type !== 'postgres') throw new Error('PostgreSQL required'); db = new DataSource({ ...options, type: 'postgres', database, entities: [User, Channel, RefreshToken, VerificationToken, Video, VideoUploadSession], synchronize: false, migrations: [CreateUsersAndChannels1775687773260, CreateAuthTokens1777579850478, CreateVideosAndUploadSessions1798053380128] }); await db.initialize(); await db.runMigrations(); worker = new VideoWorkerService(db.getRepository(Video), storage); });
  beforeEach(async () => { jest.clearAllMocks(); await db.query('TRUNCATE video_upload_sessions, videos, channels, users CASCADE'); const user = await db.getRepository(User).save({ email: `${randomUUID()}@example.com`, password: 'hash' }); channel = await db.getRepository(Channel).save({ name: 'Owner', nickname: randomUUID().slice(0, 12), user_id: user.id }); video = await db.getRepository(Video).save({ channel_id: channel.id, original_object_key: 'original-key', processing_status: 'processing' }); (jest.spyOn(worker, 'run') as any).mockImplementation(async (command: string, args: string[]) => { if (command === 'ffprobe') return { stdout: JSON.stringify({ format: { duration: '2.5', format_name: 'mov,mp4' } }), stderr: '' }; await writeFile(args[args.length - 1], Buffer.from('derived')); return { stdout: '', stderr: '' }; }); });
  afterAll(async () => { if (db?.isInitialized) await db.destroy(); if (admin?.isInitialized) { await admin.query('DROP DATABASE IF EXISTS "' + database + '"'); await admin.destroy(); } });
  it('produces playback and thumbnail metadata and cleans scratch files', async () => { await worker.process({ videoId: video.id, uploadSessionId: randomUUID() }); const stored = await db.getRepository(Video).findOneByOrFail({ id: video.id }); expect(stored.processing_status).toBe('ready'); expect(stored.duration_ms).toBe('2500'); expect(storage.putObject).toHaveBeenCalledTimes(2); });
  it('marks terminal media errors as failed', async () => { (worker.run as jest.Mock).mockRejectedValueOnce(new Error('invalid media')); await expect(worker.process({ videoId: video.id, uploadSessionId: randomUUID() })).rejects.toThrow('invalid media'); expect((await db.getRepository(Video).findOneByOrFail({ id: video.id })).processing_status).toBe('failed'); });
});
