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

describe('Video persistence (integration)', () => {
  let admin: DataSource;
  let db: DataSource;
  let videos: Repository<Video>;
  let sessions: Repository<VideoUploadSession>;
  let channel: Channel;
  const database = 'video_test_' + randomUUID().replaceAll('-', '');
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
      entities: [
        User,
        Channel,
        RefreshToken,
        VerificationToken,
        Video,
        VideoUploadSession,
      ],
      synchronize: false,
      migrations: [
        CreateUsersAndChannels1775687773260,
        CreateAuthTokens1777579850478,
        CreateVideosAndUploadSessions1798053380128,
      ],
    });
    await db.initialize();
    await db.runMigrations();
    videos = db.getRepository(Video);
    sessions = db.getRepository(VideoUploadSession);
  }, 60000);
  beforeEach(async () => {
    await db.query(
      'TRUNCATE video_upload_sessions, videos, channels, users CASCADE',
    );
    const user = await db
      .getRepository(User)
      .save({ email: 'owner@example.com', password: 'hash' });
    channel = await db
      .getRepository(Channel)
      .save({ name: 'Owner', nickname: 'owner', user_id: user.id });
  });
  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
    if (admin?.isInitialized) {
      await admin.query('DROP DATABASE IF EXISTS "' + database + '"');
      await admin.destroy();
    }
  });
  async function session(
    video: Video,
    overrides: Partial<VideoUploadSession> = {},
  ) {
    return sessions.save(
      sessions.create({
        video_id: video.id,
        channel_id: channel.id,
        object_key: randomUUID(),
        storage_upload_id: randomUUID(),
        idempotency_key: randomUUID(),
        declared_size_bytes: '10000000000',
        expires_at: new Date(Date.now() + 3600000),
        ...overrides,
      }),
    );
  }
  it('persists generated identity, defaults and nullable processing output', async () => {
    const video = await videos.save({ channel_id: channel.id });
    const stored = await videos.findOneByOrFail({ id: video.id });
    expect(stored.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(stored).toMatchObject({
      publication_status: 'draft',
      processing_status: 'awaiting_upload',
      metadata: null,
      duration_ms: null,
    });
    const upload = await session(stored);
    expect(upload.status).toBe('initiated');
    expect(upload.declared_size_bytes).toBe('10000000000');
    expect(
      (
        await videos.findOneOrFail({
          where: { id: video.id },
          relations: ['channel', 'upload_sessions'],
        })
      ).upload_sessions,
    ).toHaveLength(1);
  });
  it('keeps one active session under concurrent inserts and allows retry after expiration', async () => {
    const video = await videos.save({ channel_id: channel.id });
    const results = await Promise.allSettled([session(video), session(video)]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const active = await sessions.findOneByOrFail({ video_id: video.id });
    await sessions.update(active.id, { status: 'completing' });
    await expect(session(video)).rejects.toThrow();
    await sessions.update(active.id, { status: 'expired' });
    const retry = await session(video);
    expect(retry.video_id).toBe(video.id);
    expect(retry.id).not.toBe(active.id);
    expect(await videos.count()).toBe(1);
  });
  it('reserves idempotency keys for the channel across completed attempts', async () => {
    const first = await videos.save({ channel_id: channel.id });
    const second = await videos.save({ channel_id: channel.id });
    await session(first, {
      status: 'completed',
      idempotency_key: 'same-request',
    });
    await expect(
      session(second, { idempotency_key: 'same-request' }),
    ).rejects.toThrow();
  });
  it('rejects invalid sizes, unknown owner and mismatched session channel', async () => {
    const video = await videos.save({ channel_id: channel.id });
    for (const size of ['0', '-1', '10000000001']) {
      await expect(
        session(video, { declared_size_bytes: size }),
      ).rejects.toThrow();
    }
    await expect(videos.save({ channel_id: randomUUID() })).rejects.toThrow();
    await expect(
      session(video, { channel_id: randomUUID() }),
    ).rejects.toThrow();
  });
  it('enforces video identity and reverses and reapplies its migration', async () => {
    const video = await videos.save({ channel_id: channel.id });
    await expect(
      videos.insert({ id: video.id, channel_id: channel.id }),
    ).rejects.toThrow();
    await db.undoLastMigration();
    expect(await db.createQueryRunner().hasTable('videos')).toBe(false);
    await db.runMigrations();
    expect(await db.createQueryRunner().hasTable('video_upload_sessions')).toBe(
      true,
    );
  });
});
