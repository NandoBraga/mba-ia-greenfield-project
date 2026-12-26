import { randomUUID } from 'node:crypto';
import { request } from 'node:http';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { type TestingModule, Test } from '@nestjs/testing';
import storageConfig from '../config/storage.config';
import { configureLocalStorage } from './configure-local-storage';
import { createStorageClient } from './storage-client';
import { StorageModule } from './storage.module';
import { StorageService } from './storage.service';

describe('StorageService (integration)', () => {
  let module: TestingModule;
  let storage: StorageService;
  const config = storageConfig();
  const key = `integration/${randomUUID()}.mp4`;
  const payload = Buffer.from('fixture video bytes');

  // Connect over Compose while preserving the browser host covered by the signature.
  function requestFromContainer(
    signedUrl: string,
    init: {
      method?: string;
      headers?: Record<string, string>;
      body?: Buffer;
    } = {},
  ): Promise<Response> {
    const browserUrl = new URL(signedUrl);
    const internalUrl = new URL(
      browserUrl.pathname + browserUrl.search,
      config.endpoint,
    );
    return new Promise((resolve, reject) => {
      const req = request(
        internalUrl,
        {
          method: init.method ?? 'GET',
          headers: {
            ...init.headers,
            Host: browserUrl.host,
            ...(init.body ? { 'Content-Length': init.body.length } : {}),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('error', reject);
          res.on('end', () => {
            const headers = new Headers();
            for (const [name, values] of Object.entries(res.headersDistinct)) {
              for (const value of values ?? []) {
                headers.append(name, value);
              }
            }
            const status = res.statusCode ?? 500;
            resolve(
              new Response(status === 204 ? null : Buffer.concat(chunks), {
                status,
                headers,
              }),
            );
          });
        },
      );
      req.on('error', reject);
      req.setTimeout(5_000, () =>
        req.destroy(new Error('Storage request timed out')),
      );
      req.end(init.body);
    });
  }

  beforeAll(async () => {
    await configureLocalStorage(config);
    module = await Test.createTestingModule({
      imports: [StorageModule],
    }).compile();
    storage = module.get(StorageService);
  });

  afterAll(async () => {
    if (!module) {
      return;
    }
    const client = createStorageClient(config);
    try {
      await client.send(
        new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
      );
    } finally {
      client.destroy();
      await module.close();
    }
  });

  it('accepts browser multipart uploads, exposes ETag, and serves private byte ranges', async () => {
    const uploadId = await storage.createMultipartUpload(key, 'video/mp4');
    let completed = false;
    try {
      const url = await storage.signPart(key, uploadId, 1, 60);
      expect(new URL(url).origin).toBe(config.browserEndpoint);
      const origin = config.browserOrigin!;
      const preflight = await requestFromContainer(url, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'PUT',
        },
      });
      expect(preflight.ok).toBe(true);
      expect(preflight.headers.get('access-control-allow-origin')).toBe(origin);

      const upload = await requestFromContainer(url, {
        method: 'PUT',
        body: payload,
        headers: { Origin: origin },
      });
      expect({ status: upload.status, body: await upload.text() }).toEqual({
        status: 200,
        body: '',
      });
      expect(upload.headers.get('access-control-expose-headers')).toMatch(
        /etag/i,
      );
      const etag = upload.headers.get('etag');
      expect(etag).toBeTruthy();
      expect(await storage.listParts(key, uploadId)).toEqual([
        expect.objectContaining({
          ETag: etag,
          PartNumber: 1,
          Size: payload.length,
        }),
      ]);
      await storage.completeMultipartUpload(key, uploadId, [
        { ETag: etag!, PartNumber: 1 },
      ]);
      completed = true;
      expect((await storage.headObject(key)).ContentLength).toBe(
        payload.length,
      );

      const readUrl = await storage.signRead(key, 60);
      const response = await requestFromContainer(readUrl, {
        headers: { Range: 'bytes=0-6' },
      });
      expect(response.status).toBe(206);
      expect(response.headers.get('content-range')).toBe(
        `bytes 0-6/${payload.length}`,
      );
      expect(await response.text()).toBe('fixture');

      const unsignedUrl = new URL(readUrl);
      unsignedUrl.search = '';
      const unsigned = await requestFromContainer(unsignedUrl.href);
      expect(unsigned.ok).toBe(false);
      await unsigned.body?.cancel();
    } finally {
      if (!completed) {
        await storage.abortMultipartUpload(key, uploadId);
      }
    }
  });

  it('removes an incomplete multipart upload and its stored parts', async () => {
    const incompleteKey = `${key}-incomplete`;
    const uploadId = await storage.createMultipartUpload(
      incompleteKey,
      'video/mp4',
    );
    try {
      const url = await storage.signPart(incompleteKey, uploadId, 1, 60);
      const response = await requestFromContainer(url, {
        method: 'PUT',
        body: payload,
      });
      expect(response.status).toBe(200);
      expect(await storage.listParts(incompleteKey, uploadId)).toHaveLength(1);
    } finally {
      await storage.abortMultipartUpload(incompleteKey, uploadId);
    }
    await expect(
      storage.listParts(incompleteKey, uploadId),
    ).rejects.toMatchObject({
      name: 'NoSuchUpload',
    });
  });
});
