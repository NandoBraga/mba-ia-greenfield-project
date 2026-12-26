import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Video } from './video.entity';
import { VideoUploadSession } from './video-upload-session.entity';
import { VideoQueueService } from './video-queue.service';
import { VideoUploadSessionService } from './video-upload-session.service';
import { StorageModule } from '../storage/storage.module';
import { VideoUploadCompletionService } from './video-upload-completion.service';
import { VideoWorkerService } from './video-worker.service';
import { VideoMediaService } from './video-media.service';
import { VideoUploadController } from './video-upload.controller';
import { Channel } from '../channels/entities/channel.entity';
import { VideoMediaController } from './video-media.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Video, VideoUploadSession, Channel]), StorageModule],
  providers: [VideoQueueService, VideoUploadSessionService, VideoUploadCompletionService, VideoWorkerService, VideoMediaService],
  exports: [VideoQueueService, VideoUploadSessionService, VideoUploadCompletionService, VideoWorkerService, VideoMediaService],
  controllers: [VideoUploadController, VideoMediaController],
})
export class VideosModule {}
