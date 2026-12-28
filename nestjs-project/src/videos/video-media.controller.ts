import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.types';
import { Channel } from '../channels/entities/channel.entity';
import { VideoMediaService } from './video-media.service';

@ApiTags('video media')
@ApiBearerAuth()
@Controller('videos')
export class VideoMediaController {
  constructor(private readonly media: VideoMediaService, @InjectRepository(Channel) private readonly channels: Repository<Channel>) {}

  @Get(':videoId')
  async get(@CurrentUser() user: JwtPayload, @Param('videoId') videoId: string) {
    const video = await this.media.getVideo(await this.channelId(user), videoId);
    return { id: video.id, status: video.processing_status, durationMs: video.duration_ms, metadata: video.metadata };
  }

  @Get(':videoId/playback')
  async playback(@CurrentUser() user: JwtPayload, @Param('videoId') videoId: string, @Query('expiresIn') expiresIn?: string) {
    return { url: await this.media.signPlayback(await this.channelId(user), videoId, Number(expiresIn) || 300) };
  }

  @Get(':videoId/thumbnail')
  async thumbnail(@CurrentUser() user: JwtPayload, @Param('videoId') videoId: string) {
    return { url: await this.media.signThumbnail(await this.channelId(user), videoId) };
  }

  @Get(':videoId/download')
  async download(@CurrentUser() user: JwtPayload, @Param('videoId') videoId: string) {
    return { url: await this.media.signOriginalDownload(await this.channelId(user), videoId) };
  }

  private async channelId(user: JwtPayload) {
    const channel = await this.channels.findOneBy({ user_id: user.sub });
    if (!channel) throw new Error('Authenticated user has no channel');
    return channel.id;
  }
}
