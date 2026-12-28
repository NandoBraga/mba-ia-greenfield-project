import { type Readable } from 'node:stream';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  HeadObjectCommand,
  paginateListParts,
  PutObjectCommand,
  type CompletedPart,
  type Part,
  type S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import storageConfig from '../config/storage.config';
import { createStorageClient } from './storage-client';

@Injectable()
export class StorageService implements OnModuleDestroy {
  private readonly client: S3Client;
  private readonly signer: S3Client;

  constructor(
    @Inject(storageConfig.KEY)
    private readonly config: ConfigType<typeof storageConfig>,
  ) {
    this.client = createStorageClient(config);
    this.signer = config.browserEndpoint
      ? createStorageClient(config, config.browserEndpoint)
      : this.client;
  }

  onModuleDestroy(): void {
    this.client.destroy();
    if (this.signer !== this.client) {
      this.signer.destroy();
    }
  }

  async createMultipartUpload(
    key: string,
    contentType: string,
  ): Promise<string> {
    const { UploadId } = await this.client.send(
      new CreateMultipartUploadCommand({
        Bucket: this.config.bucket,
        Key: key,
        ContentType: contentType,
      }),
    );
    if (!UploadId) {
      throw new Error('Object storage did not return a multipart upload ID');
    }
    return UploadId;
  }

  signPart(
    key: string,
    uploadId: string,
    partNumber: number,
    expiresIn: number,
  ) {
    return getSignedUrl(
      this.signer,
      new UploadPartCommand({
        Bucket: this.config.bucket,
        Key: key,
        UploadId: uploadId,
        PartNumber: partNumber,
      }),
      { expiresIn },
    );
  }

  async listParts(key: string, uploadId: string): Promise<Part[]> {
    const parts: Part[] = [];
    for await (const page of paginateListParts(
      { client: this.client },
      { Bucket: this.config.bucket, Key: key, UploadId: uploadId },
    )) {
      parts.push(...(page.Parts ?? []));
    }
    return parts;
  }

  completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: CompletedPart[],
  ) {
    return this.client.send(
      new CompleteMultipartUploadCommand({
        Bucket: this.config.bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: { Parts: parts },
      }),
    );
  }

  abortMultipartUpload(key: string, uploadId: string) {
    return this.client.send(
      new AbortMultipartUploadCommand({
        Bucket: this.config.bucket,
        Key: key,
        UploadId: uploadId,
      }),
    );
  }

  headObject(key: string) {
    return this.client.send(
      new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
    );
  }

  getObject(key: string, range?: string) {
    return this.client.send(
      new GetObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Range: range,
      }),
    );
  }

  putObject(key: string, body: Buffer | Readable, contentType: string) {
    return this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  signRead(key: string, expiresIn: number, contentDisposition?: string) {
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        ResponseContentDisposition: contentDisposition,
      }),
      { expiresIn },
    );
  }
}
