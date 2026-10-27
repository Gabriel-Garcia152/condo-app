import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3StorageService } from './s3-storage.service';
import { LocalStorageService } from './local-storage.service';
import type {
  StorageService,
  UploadOptions,
  UploadResult,
} from './storage.interface';

@Injectable()
export class StorageServiceFacade implements StorageService {
  private readonly driver: StorageService;

  constructor(private readonly config: ConfigService) {
    const driverType = this.config.getOrThrow<string>('STORAGE_DRIVER');
    this.driver =
      driverType === 'local'
        ? new LocalStorageService(config)
        : new S3StorageService(config);
  }

  async upload(file: UploadOptions): Promise<UploadResult> {
    return this.driver.upload(file);
  }

  async delete(key: string): Promise<void> {
    return this.driver.delete(key);
  }

  getPublicUrl(): string {
    return this.driver.getPublicUrl();
  }

  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string> {
    return this.driver.getSignedUrl(key, expiresInSeconds);
  }
}
