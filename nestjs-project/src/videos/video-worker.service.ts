import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Repository } from 'typeorm';
import { StorageService } from '../storage/storage.service';
import { Video } from './video.entity';
import { VideoProcessPayload } from './video-queue.service';

const execFileAsync = promisify(execFile);

@Injectable()
export class VideoWorkerService {
  constructor(
    @InjectRepository(Video) private readonly videos: Repository<Video>,
    private readonly storage: StorageService,
  ) {}

  async process(payload: VideoProcessPayload): Promise<void> {
    const video = await this.videos.findOneBy({ id: payload.videoId });
    if (!video?.original_object_key) throw new Error('Original video is unavailable');
    const scratchRoot = process.env.WORKER_SCRATCH_DIR ?? tmpdir();
    const dir = await mkdtemp(join(scratchRoot, 'streamtube-worker-'));
    const input = join(dir, 'input');
    const output = join(dir, 'playback.mp4');
    const thumbnail = join(dir, 'thumbnail.jpg');
    try {
      const object = await this.storage.getObject(video.original_object_key);
      if (!object.Body) throw new Error('Original body is unavailable');
      await writeFile(input, Buffer.from(await object.Body.transformToByteArray()));
      const probe = await this.run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:format_name', '-of', 'json', input]);
      const metadata = JSON.parse(probe.stdout) as { format?: { duration?: string; format_name?: string } };
      await this.run('ffmpeg', ['-y', '-i', input, '-c:v', 'libx264', '-c:a', 'aac', '-movflags', '+faststart', output]);
      await this.run('ffmpeg', ['-y', '-ss', '00:00:01', '-i', input, '-frames:v', '1', thumbnail]);
      const playbackKey = `videos/${video.channel_id}/${video.id}/playback.mp4`;
      const thumbnailKey = `videos/${video.channel_id}/${video.id}/thumbnail.jpg`;
      await this.storage.putObject(playbackKey, await readFile(output), 'video/mp4');
      await this.storage.putObject(thumbnailKey, await readFile(thumbnail), 'image/jpeg');
      await this.videos.update(video.id, {
        processing_status: 'ready', playback_object_key: playbackKey, thumbnail_object_key: thumbnailKey,
        duration_ms: metadata.format?.duration ? String(Math.round(Number(metadata.format.duration) * 1000)) : null,
        metadata: metadata as any,
      });
    } catch (error) {
      await this.videos.update(payload.videoId, { processing_status: 'failed', metadata: { error: String(error) } });
      throw error;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  run(command: string, args: string[]) {
    return execFileAsync(command, args, { maxBuffer: 1024 * 1024 });
  }
}
