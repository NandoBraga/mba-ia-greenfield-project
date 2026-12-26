import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { StorageService } from '../storage/storage.service';
import { Video } from './video.entity';
import { VideoUploadSession } from './video-upload-session.entity';

export interface StartUploadInput {
  videoId: string;
  idempotencyKey: string;
  declaredSizeBytes: number;
  contentType: string;
  expiresInSeconds?: number;
}

@Injectable()
export class VideoUploadSessionService {
  constructor(
    @InjectRepository(Video) private readonly videos: Repository<Video>,
    @InjectRepository(VideoUploadSession)
    private readonly sessions: Repository<VideoUploadSession>,
    private readonly storage: StorageService,
    private readonly dataSource: DataSource,
  ) {}

  async start(channelId: string, input: StartUploadInput) {
    const video = await this.videos.findOneBy({ id: input.videoId });
    if (!video) throw new NotFoundException('Video not found');
    if (video.channel_id !== channelId) throw new ForbiddenException('Channel mismatch');
    const existing = await this.sessions.findOneBy({
      channel_id: channelId,
      idempotency_key: input.idempotencyKey,
    });
    if (existing) return this.response(existing);
    const objectKey = `videos/${channelId}/${video.id}/original`;
    const uploadId = await this.storage.createMultipartUpload(objectKey, input.contentType);
    try {
      const session = await this.sessions.save({
        video_id: video.id,
        channel_id: channelId,
        object_key: objectKey,
        storage_upload_id: uploadId,
        idempotency_key: input.idempotencyKey,
        declared_size_bytes: String(input.declaredSizeBytes),
        expires_at: new Date(Date.now() + (input.expiresInSeconds ?? 3600) * 1000),
      });
      return this.response(session);
    } catch (error) {
      await this.storage.abortMultipartUpload(objectKey, uploadId);
      throw error;
    }
  }

  async resume(channelId: string, sessionId: string) {
    const session = await this.authorized(channelId, sessionId);
    if (session.status !== 'initiated' || session.expires_at <= new Date()) {
      if (session.status === 'initiated' && session.expires_at <= new Date()) {
        await this.expire(channelId, sessionId);
      }
      throw new NotFoundException('Upload session is not resumable');
    }
    return this.response(session);
  }

  async listParts(channelId: string, sessionId: string) {
    const session = await this.authorized(channelId, sessionId);
    return this.storage.listParts(session.object_key, session.storage_upload_id);
  }

  async signParts(channelId: string, sessionId: string, partNumbers: number[], expiresIn = 900) {
    const session = await this.authorized(channelId, sessionId);
    return Promise.all(partNumbers.map((partNumber) => ({
      partNumber,
      url: this.storage.signPart(session.object_key, session.storage_upload_id, partNumber, expiresIn),
    })));
  }

  async cancel(channelId: string, sessionId: string) {
    const session = await this.authorized(channelId, sessionId);
    if (session.status === 'cancelled' || session.status === 'expired') return session;
    await this.storage.abortMultipartUpload(session.object_key, session.storage_upload_id);
    session.status = 'cancelled';
    return this.sessions.save(session);
  }

  async expire(channelId: string, sessionId: string) {
    const session = await this.authorized(channelId, sessionId);
    if (session.status !== 'initiated' && session.status !== 'completing') return session;
    await this.storage.abortMultipartUpload(session.object_key, session.storage_upload_id);
    session.status = 'expired';
    return this.sessions.save(session);
  }

  private async authorized(channelId: string, sessionId: string) {
    const session = await this.sessions.findOneBy({ id: sessionId });
    if (!session) throw new NotFoundException('Upload session not found');
    if (session.channel_id !== channelId) throw new ForbiddenException('Channel mismatch');
    return session;
  }

  private response(session: VideoUploadSession) {
    return {
      id: session.id,
      videoId: session.video_id,
      objectKey: session.object_key,
      uploadId: session.storage_upload_id,
      status: session.status,
      expiresAt: session.expires_at,
    };
  }
}
