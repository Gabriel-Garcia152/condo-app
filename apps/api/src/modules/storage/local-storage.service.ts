import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as path from 'path';
import { createHmac } from 'crypto';
import type {
  StorageService,
  UploadOptions,
  UploadResult,
} from './storage.interface';

@Injectable()
export class LocalStorageService implements StorageService {
  private readonly uploadDir: string;
  private readonly publicUrl: string;
  private readonly signingSecret: string;
  private readonly logger = new Logger(LocalStorageService.name);

  constructor(private readonly config: ConfigService) {
    this.uploadDir = this.config.getOrThrow<string>('UPLOAD_DIR');
    this.publicUrl =
      this.config.get<string>('LOCAL_PUBLIC_URL') ||
      'http://localhost:3000/uploads';
    this.signingSecret = this.config.getOrThrow<string>('SUPABASE_JWT_SECRET');
  }

  async upload(file: UploadOptions): Promise<UploadResult> {
    const safeFolder = file.folder.replace(/\.\./g, '');
    const dir = path.resolve(path.join(this.uploadDir, safeFolder));
    const absoluteUploadDir = path.resolve(this.uploadDir);

    if (!dir.startsWith(absoluteUploadDir)) {
      throw new Error('Path traversal detected');
    }
    await fs.mkdir(dir, { recursive: true });

    const safeName = file.originalName
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/\.\./g, '');
    const key = `${safeFolder}/${Date.now()}-${safeName}`;
    const filePath = path.resolve(path.join(this.uploadDir, key));

    if (!filePath.startsWith(absoluteUploadDir)) {
      throw new Error('Path traversal detected');
    }

    await fs.writeFile(filePath, file.buffer);
    this.logger.log(`Uploaded: ${key}`);
    return { url: `${this.publicUrl}/${key}`, key };
  }

  async delete(key: string): Promise<void> {
    const safeKey = key.replace(/\.\./g, '');
    const filePath = path.resolve(path.join(this.uploadDir, safeKey));
    const absoluteUploadDir = path.resolve(this.uploadDir);

    if (!filePath.startsWith(absoluteUploadDir)) {
      throw new Error('Path traversal detected');
    }

    try {
      await fs.unlink(filePath);
      this.logger.log(`Deleted: ${key}`);
    } catch (error) {
      this.logger.error(`Failed to delete local file: ${key}`, error);
    }
  }

  getPublicUrl(): string {
    return this.publicUrl;
  }

  getSignedUrl(key: string, expiresInSeconds = 900): Promise<string> {
    const safeKey = this.sanitizeKey(key);
    const expires =
      Math.floor(Date.now() / 1000) +
      Math.min(Math.max(expiresInSeconds, 1), 900);
    const signature = createHmac('sha256', this.signingSecret)
      .update(`${safeKey}:${expires}`)
      .digest('hex');
    const encodedKey = safeKey.split('/').map(encodeURIComponent).join('/');
    return Promise.resolve(
      `${this.publicUrl}/${encodedKey}?expires=${expires}&signature=${signature}`,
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
