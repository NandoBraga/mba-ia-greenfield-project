import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { StorageService } from '../storage/storage.service';
import { Video } from './video.entity';
import { VideoUploadSession } from './video-upload-session.entity';
import { VideoQueueService } from './video-queue.service';

export interface CompleteUploadInput {
  parts: Array<{ partNumber: number; etag: string }>;
}

@Injectable()
export class VideoUploadCompletionService {
  constructor(
    @InjectRepository(Video) private readonly videos: Repository<Video>,
    @InjectRepository(VideoUploadSession) private readonly sessions: Repository<VideoUploadSession>,
    private readonly storage: StorageService,
    private readonly queue: VideoQueueService,
    private readonly dataSource: DataSource,
  ) {}

  async complete(channelId: string, sessionId: string, input: CompleteUploadInput) {
    const session = await this.sessions.findOneBy({ id: sessionId, channel_id: channelId });
    if (!session) throw new NotFoundException('Upload session not found');
    if (session.status === 'completed') return session;
    if (session.status !== 'initiated' && session.status !== 'completing') {
      throw new ConflictException('Upload session is not completable');
    }
    const storedParts = await this.storage.listParts(session.object_key, session.storage_upload_id);
    const byNumber = new Map(storedParts.map((part) => [part.PartNumber, part]));
    const parts = input.parts.map((part) => {
      const stored = byNumber.get(part.partNumber);
      if (!stored || stored.ETag !== part.etag) throw new ConflictException('Part ETag mismatch');
      return { PartNumber: part.partNumber, ETag: stored.ETag };
    });
    const total = storedParts.reduce((sum, part) => sum + Number(part.Size ?? 0), 0);
    if (total !== Number(session.declared_size_bytes)) throw new ConflictException('Upload size mismatch');
    await this.storage.completeMultipartUpload(session.object_key, session.storage_upload_id, parts);
    try {
      await this.dataSource.transaction(async (manager) => {
        const current = await manager.findOneByOrFail(VideoUploadSession, { id: session.id });
        if (current.status === 'completed') return;
        await manager.update(VideoUploadSession, session.id, { status: 'completed' });
        await manager.update(Video, session.video_id, { original_object_key: session.object_key });
        await this.queue.enqueueWithManager(manager, { videoId: session.video_id, uploadSessionId: session.id });
      });
    } catch (error) {
      throw error;
    }
    return this.sessions.findOneByOrFail({ id: session.id });
  }
}
