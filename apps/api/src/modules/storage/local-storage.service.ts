import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs/promises';
import * as path from 'path';
import type {
  StorageService,
  UploadOptions,
  UploadResult,
} from './storage.interface';

@Injectable()
export class LocalStorageService implements StorageService {
  private readonly uploadDir: string;
  private readonly publicUrl: string;
  private readonly logger = new Logger(LocalStorageService.name);

  constructor(private readonly config: ConfigService) {
    this.uploadDir = this.config.getOrThrow<string>('UPLOAD_DIR');
    this.publicUrl =
      this.config.get<string>('LOCAL_PUBLIC_URL') ||
      'http://localhost:3000/uploads';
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
}
