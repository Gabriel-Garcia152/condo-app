import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl as createSignedUrl } from '@aws-sdk/s3-request-presigner';
import type {
  StorageService,
  UploadOptions,
  UploadResult,
} from './storage.interface';

@Injectable()
export class S3StorageService implements StorageService {
  private readonly s3: S3Client;
  private readonly presignClient: S3Client;
  private readonly bucket: string;
  private readonly publicUrl: string;
  private readonly logger = new Logger(S3StorageService.name);

  constructor(private readonly config: ConfigService) {
    const clientOptions = {
      region: this.config.getOrThrow<string>('S3_REGION'),
      credentials: {
        accessKeyId: this.config.getOrThrow<string>('S3_ACCESS_KEY'),
        secretAccessKey: this.config.getOrThrow<string>('S3_SECRET_KEY'),
      },
      forcePathStyle: true,
    };
    this.s3 = new S3Client({
      ...clientOptions,
      endpoint: this.config.getOrThrow<string>('S3_ENDPOINT'),
    });
    this.presignClient = new S3Client({
      ...clientOptions,
      endpoint: this.config.getOrThrow<string>('S3_PUBLIC_ENDPOINT'),
    });
    this.bucket = this.config.getOrThrow<string>('S3_BUCKET');
    this.publicUrl = this.config.getOrThrow<string>('S3_PUBLIC_URL');
  }

  async upload(file: UploadOptions): Promise<UploadResult> {
    const safeFolder = file.folder.replace(/\.\./g, '');
    const safeName = file.originalName
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/\.\./g, '');
    const key = `${safeFolder}/${Date.now()}-${safeName}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimeType,
      }),
    );

    this.logger.log(`Uploaded: ${key}`);
    return { url: `${this.publicUrl}/${key}`, key };
  }

  async delete(key: string): Promise<void> {
    const safeKey = key.replace(/\.\./g, '');
    try {
      await this.s3.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        }),
      );
      this.logger.log(`Deleted: ${key}`);
    } catch (error) {
      this.logger.error(`Failed to delete object from S3: ${key}`, error);
    }
  }

  getPublicUrl(): string {
    return this.publicUrl;
  }

  getSignedUrl(key: string, expiresInSeconds = 900): Promise<string> {
    const safeKey = this.sanitizeKey(key);
    return createSignedUrl(
      this.presignClient,
      new GetObjectCommand({ Bucket: this.bucket, Key: safeKey }),
      { expiresIn: Math.min(Math.max(expiresInSeconds, 1), 900) },
    );
  }

  private sanitizeKey(key: string): string {
    const safeKey = key.replace(/\\/g, '/');
    if (
      !safeKey ||
      safeKey.startsWith('/') ||
      safeKey.split('/').includes('..')
    ) {
      throw new Error('Invalid storage key');
    }
    return safeKey;
  }
}
