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

@Module({
  imports: [TypeOrmModule.forFeature([Video, VideoUploadSession]), StorageModule],
  providers: [VideoQueueService, VideoUploadSessionService, VideoUploadCompletionService, VideoWorkerService, VideoMediaService],
  exports: [VideoQueueService, VideoUploadSessionService, VideoUploadCompletionService, VideoWorkerService, VideoMediaService],
})
export class VideosModule {}
