import { ForbiddenException } from '@nestjs/common';
import { VideoUploadSessionService } from './video-upload-session.service';

describe('VideoUploadSessionService', () => {
  const video = { id: 'video-1', channel_id: 'channel-1' } as any;
  const session = {
    id: 'session-1', video_id: 'video-1', channel_id: 'channel-1',
    object_key: 'videos/channel-1/video-1/original', storage_upload_id: 'upload-1',
    idempotency_key: 'same', status: 'initiated', expires_at: new Date(Date.now() + 60000),
  } as any;
  const videos = { findOneBy: jest.fn() } as any;
  const sessions = { findOneBy: jest.fn(), save: jest.fn() } as any;
  const storage = { createMultipartUpload: jest.fn(), abortMultipartUpload: jest.fn(), listParts: jest.fn(), signPart: jest.fn() } as any;
  const service = new VideoUploadSessionService(videos, sessions, storage, {} as any);

  beforeEach(() => jest.clearAllMocks());

  it('returns the same identity for a repeated idempotency key', async () => {
    videos.findOneBy.mockResolvedValue(video);
    sessions.findOneBy.mockResolvedValue(session);
    await expect(service.start('channel-1', { videoId: 'video-1', idempotencyKey: 'same', declaredSizeBytes: 10, contentType: 'video/mp4' }))
      .resolves.toMatchObject({ id: 'session-1', uploadId: 'upload-1' });
    expect(storage.createMultipartUpload).not.toHaveBeenCalled();
  });

  it('rejects a session requested by another channel', async () => {
    sessions.findOneBy.mockResolvedValue(session);
    await expect(service.resume('other-channel', 'session-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('cancels an active session and aborts its multipart upload', async () => {
    sessions.findOneBy.mockResolvedValue(session);
    sessions.save.mockResolvedValue({ ...session, status: 'cancelled' });
    await expect(service.cancel('channel-1', 'session-1')).resolves.toMatchObject({ status: 'cancelled' });
    expect(storage.abortMultipartUpload).toHaveBeenCalledWith(session.object_key, session.storage_upload_id);
  });
});
