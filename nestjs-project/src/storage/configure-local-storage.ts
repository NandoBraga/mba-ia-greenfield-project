import {
  PutBucketCorsCommand,
  PutBucketLifecycleConfigurationCommand,
} from '@aws-sdk/client-s3';
import storageConfig from '../config/storage.config';
import { createStorageClient } from './storage-client';

export async function configureLocalStorage(
  config: ReturnType<typeof storageConfig>,
): Promise<void> {
  if (!config.endpoint || !config.browserOrigin) {
    throw new Error(
      'Local storage requires STORAGE_ENDPOINT and STORAGE_BROWSER_ORIGIN',
    );
  }

  const client = createStorageClient(config);
  try {
    await client.send(
      new PutBucketCorsCommand({
        Bucket: config.bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: [config.browserOrigin],
              AllowedMethods: ['GET', 'HEAD', 'PUT'],
              AllowedHeaders: ['*'],
              ExposeHeaders: ['ETag', 'Content-Range', 'Accept-Ranges'],
            },
          ],
        },
      }),
    );
    await client.send(
      new PutBucketLifecycleConfigurationCommand({
        Bucket: config.bucket,
        LifecycleConfiguration: {
          Rules: [
            {
              ID: 'abort-incomplete-uploads',
              Filter: { Prefix: '' },
              Status: 'Enabled',
              AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 },
            },
          ],
        },
      }),
    );
  } finally {
    client.destroy();
  }
}

if (require.main === module) {
  configureLocalStorage(storageConfig()).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
