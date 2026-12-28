import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { VideoMediaService } from './video-media.service';

describe('VideoMediaService', () => {
  const video = { id: 'v1', channel_id: 'c1', processing_status: 'ready', original_object_key: 'original', playback_object_key: 'playback', thumbnail_object_key: 'thumb' } as any;
  const videos = { findOneBy: jest.fn() } as any;
  const storage = { signRead: jest.fn().mockResolvedValue('signed'), getObject: jest.fn() } as any;
  const service = new VideoMediaService(videos, storage);
  beforeEach(() => { jest.clearAllMocks(); videos.findOneBy.mockResolvedValue(video); });

  it('signs playback and thumbnail only when ready', async () => {
    await expect(service.signPlayback('c1', 'v1')).resolves.toBe('signed');
    await expect(service.signThumbnail('c1', 'v1')).resolves.toBe('signed');
    expect(storage.signRead).toHaveBeenCalledTimes(2);
  });
  it('rejects a different owner', async () => {
    await expect(service.getVideo('other', 'v1')).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('does not expose a draft', async () => {
    videos.findOneBy.mockResolvedValue({ ...video, processing_status: 'awaiting_upload' });
    await expect(service.signPlayback('c1', 'v1')).rejects.toBeInstanceOf(NotFoundException);
  });
});
