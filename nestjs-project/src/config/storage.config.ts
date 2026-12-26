import { registerAs } from '@nestjs/config';

export default registerAs('storage', () => ({
  bucket: process.env.STORAGE_BUCKET ?? 'streamtube-media',
  region: process.env.STORAGE_REGION ?? 'us-east-1',
  endpoint: process.env.STORAGE_ENDPOINT,
  browserEndpoint: process.env.STORAGE_BROWSER_ENDPOINT,
  accessKeyId: process.env.STORAGE_ACCESS_KEY_ID,
  secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY,
  browserOrigin: process.env.STORAGE_BROWSER_ORIGIN,
}));
