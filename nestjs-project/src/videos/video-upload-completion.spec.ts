import { ConflictException } from '@nestjs/common';
import { VideoUploadCompletionService } from './video-upload-completion.service';

describe('VideoUploadCompletionService', () => {
  const session = { id: 's1', video_id: 'v1', channel_id: 'c1', status: 'initiated', object_key: 'key', storage_upload_id: 'u1', declared_size_bytes: '10' } as any;
  const sessions = { findOneBy: jest.fn(), findOneByOrFail: jest.fn() } as any;
  const videos = {} as any;
  const storage = { listParts: jest.fn(), completeMultipartUpload: jest.fn() } as any;
  const queue = { enqueueWithManager: jest.fn() } as any;
  const dataSource = { transaction: jest.fn((cb) => cb({ findOneByOrFail: jest.fn().mockResolvedValue(session), update: jest.fn() })) } as any;
  const service = new VideoUploadCompletionService(videos, sessions, storage, queue, dataSource);
  beforeEach(() => jest.clearAllMocks());

  it('rejects an ETag that does not match the stored part', async () => {
    sessions.findOneBy.mockResolvedValue(session); storage.listParts.mockResolvedValue([{ PartNumber: 1, ETag: 'actual', Size: 10 }]);
    await expect(service.complete('c1', 's1', { parts: [{ partNumber: 1, etag: 'wrong' }] })).rejects.toBeInstanceOf(ConflictException);
  });

  it('accepts the object and queues processing after validation', async () => {
    sessions.findOneBy.mockResolvedValue(session); sessions.findOneByOrFail.mockResolvedValue({ ...session, status: 'completed' });
    storage.listParts.mockResolvedValue([{ PartNumber: 1, ETag: 'etag', Size: 10 }]);
    await expect(service.complete('c1', 's1', { parts: [{ partNumber: 1, etag: 'etag' }] })).resolves.toMatchObject({ status: 'completed' });
    expect(storage.completeMultipartUpload).toHaveBeenCalled(); expect(queue.enqueueWithManager).toHaveBeenCalled();
  });

  it('is idempotent after the session is already completed', async () => {
    sessions.findOneBy.mockResolvedValue({ ...session, status: 'completed' });
    await expect(service.complete('c1', 's1', { parts: [] })).resolves.toMatchObject({ status: 'completed' });
    expect(storage.listParts).not.toHaveBeenCalled();
  });
});
