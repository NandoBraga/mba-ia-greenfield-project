import { S3Client } from '@aws-sdk/client-s3';
import { type ConfigType } from '@nestjs/config';
import type storageConfig from '../config/storage.config';

export function createStorageClient(
  config: ConfigType<typeof storageConfig>,
  endpoint = config.endpoint,
): S3Client {
  const { region, accessKeyId, secretAccessKey } = config;
  return new S3Client({
    region,
    endpoint,
    forcePathStyle: Boolean(endpoint),
    // The part body is sent by the browser after signing.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials:
      accessKeyId && secretAccessKey
        ? { accessKeyId, secretAccessKey }
        : undefined,
  });
}
