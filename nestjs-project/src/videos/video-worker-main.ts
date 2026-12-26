import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { VideoQueueService } from './video-queue.service';
import { VideoWorkerService } from './video-worker.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'warn', 'error'] });
  const queue = app.get(VideoQueueService);
  const worker = app.get(VideoWorkerService);
  await queue.work((payload) => worker.process(payload));
  const shutdown = async () => { await app.close(); process.exit(0); };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void main();
