import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StorageService } from '../storage/storage.service';
import { Video } from './video.entity';

@Injectable()
export class VideoMediaService {
  constructor(
    @InjectRepository(Video) private readonly videos: Repository<Video>,
    private readonly storage: StorageService,
  ) {}

  async getVideo(channelId: string, videoId: string) {
    const video = await this.authorize(channelId, videoId);
    if (video.processing_status === 'awaiting_upload' || !video.original_object_key) {
      throw new NotFoundException('Video is not available');
    }
    return video;
  }

  async signPlayback(channelId: string, videoId: string, expiresIn = 300) {
    const video = await this.authorize(channelId, videoId);
    if (video.processing_status !== 'ready' || !video.playback_object_key) {
      throw new NotFoundException('Playback is not ready');
    }
    return this.storage.signRead(video.playback_object_key, expiresIn);
  }

  async signThumbnail(channelId: string, videoId: string, expiresIn = 300) {
    const video = await this.authorize(channelId, videoId);
    if (video.processing_status !== 'ready' || !video.thumbnail_object_key) {
      throw new NotFoundException('Thumbnail is not ready');
    }
    return this.storage.signRead(video.thumbnail_object_key, expiresIn);
  }

  async signOriginalDownload(channelId: string, videoId: string, expiresIn = 300) {
    const video = await this.getVideo(channelId, videoId);
    return this.storage.signRead(video.original_object_key as string, expiresIn, `attachment; filename="${video.id}.original"`);
  }

  async getPlaybackRange(channelId: string, videoId: string, range?: string) {
    const video = await this.authorize(channelId, videoId);
    if (video.processing_status !== 'ready' || !video.playback_object_key) {
      throw new NotFoundException('Playback is not ready');
    }
    return this.storage.getObject(video.playback_object_key, range);
  }

  private async authorize(channelId: string, videoId: string) {
    const video = await this.videos.findOneBy({ id: videoId });
    if (!video) throw new NotFoundException('Video not found');
    if (video.channel_id !== channelId) throw new ForbiddenException('Channel mismatch');
    return video;
  }
}
