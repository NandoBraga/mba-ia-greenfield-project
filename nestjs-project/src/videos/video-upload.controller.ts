import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.types';
import { Channel } from '../channels/entities/channel.entity';
import { VideoUploadSessionService } from './video-upload-session.service';
import { VideoUploadCompletionService } from './video-upload-completion.service';

class StartUploadDto { videoId: string; idempotencyKey: string; declaredSizeBytes: number; contentType: string; expiresInSeconds?: number; }
class SignPartsDto { partNumbers: number[]; expiresIn?: number; }
class CompleteUploadDto { parts: Array<{ partNumber: number; etag: string }>; }

@ApiTags('video uploads')
@ApiBearerAuth()
@Controller('videos/uploads')
export class VideoUploadController {
  constructor(
    private readonly sessions: VideoUploadSessionService,
    private readonly completion: VideoUploadCompletionService,
    @InjectRepository(Channel) private readonly channels: Repository<Channel>,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Start an idempotent multipart upload' })
  async start(@CurrentUser() user: JwtPayload, @Body() body: StartUploadDto) {
    return this.sessions.start(await this.channelId(user), body);
  }

  @Get(':sessionId')
  async resume(@CurrentUser() user: JwtPayload, @Param('sessionId') id: string) { return this.sessions.resume(await this.channelId(user), id); }

  @Get(':sessionId/parts')
  async parts(@CurrentUser() user: JwtPayload, @Param('sessionId') id: string) { return this.sessions.listParts(await this.channelId(user), id); }

  @Post(':sessionId/sign')
  async sign(@CurrentUser() user: JwtPayload, @Param('sessionId') id: string, @Body() body: SignPartsDto) { return this.sessions.signParts(await this.channelId(user), id, body.partNumbers, body.expiresIn); }

  @Post(':sessionId/complete')
  @HttpCode(202)
  async complete(@CurrentUser() user: JwtPayload, @Param('sessionId') id: string, @Body() body: CompleteUploadDto) { return this.completion.complete(await this.channelId(user), id, body); }

  @Delete(':sessionId')
  @HttpCode(204)
  async cancel(@CurrentUser() user: JwtPayload, @Param('sessionId') id: string): Promise<void> { await this.sessions.cancel(await this.channelId(user), id); }

  private async channelId(user: JwtPayload) {
    const channel = await this.channels.findOneBy({ user_id: user.sub });
    if (!channel) throw new Error('Authenticated user has no channel');
    return channel.id;
  }
}
