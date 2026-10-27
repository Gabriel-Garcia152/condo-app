export interface UploadOptions {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder: string;
}

export interface UploadResult {
  url: string;
  key: string;
}

export interface StorageService {
  upload(file: UploadOptions): Promise<UploadResult>;
  delete(key: string): Promise<void>;
  getPublicUrl(): string;
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
}
