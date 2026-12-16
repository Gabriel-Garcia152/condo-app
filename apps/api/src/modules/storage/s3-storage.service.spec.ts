import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { S3StorageService } from './s3-storage.service';

jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send: jest.fn() })),
  PutObjectCommand: jest.fn(),
  DeleteObjectCommand: jest.fn(),
  GetObjectCommand: jest.fn(),
}));
jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn().mockResolvedValue('https://signed.example.com'),
}));

type S3ServiceInternals = {
  s3: { send: jest.Mock };
  logger: Logger;
};

function makeConfig() {
  const values: Record<string, string> = {
    S3_ENDPOINT: 'https://s3.example.com',
    S3_PUBLIC_ENDPOINT: 'https://s3.example.com',
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY: 'access-key',
    S3_SECRET_KEY: 'secret-key',
    S3_BUCKET: 'my-bucket',
    S3_PUBLIC_URL: 'https://cdn.example.com',
  };
  return {
    getOrThrow: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

function makeService() {
  const service = new S3StorageService(makeConfig());
  const send = (service as unknown as S3ServiceInternals).s3.send;
  return { service, send };
}

const file = {
  folder: 'photos',
  originalName: 'vacation.png',
  buffer: Buffer.from('bytes'),
  mimeType: 'image/png',
};

describe('S3StorageService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(new S3StorageService(makeConfig())).toBeDefined();
  });

  it('configures the S3 client from env vars', () => {
    new S3StorageService(makeConfig());

    expect(S3Client).toHaveBeenCalledWith({
      endpoint: 'https://s3.example.com',
      region: 'us-east-1',
      credentials: {
        accessKeyId: 'access-key',
        secretAccessKey: 'secret-key',
      },
      forcePathStyle: true,
    });
  });

  it('uploads a file and returns its public URL', async () => {
    const { service, send } = makeService();
    send.mockResolvedValue({});

    const result = await service.upload(file);

    const [command] = (PutObjectCommand as unknown as jest.Mock).mock
      .calls[0] as [
      { Bucket: string; Key: string; Body: Buffer; ContentType: string },
    ];
    expect(command.Bucket).toBe('my-bucket');
    expect(command.Key).toMatch(/^photos\/\d+-vacation\.png$/);
    expect(command.Body).toBe(file.buffer);
    expect(command.ContentType).toBe('image/png');
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.url).toMatch(
      /^https:\/\/cdn\.example\.com\/photos\/\d+-vacation\.png$/,
    );
  });

  it('sanitizes the file name before uploading', async () => {
    const { service, send } = makeService();
    send.mockResolvedValue({});

    const result = await service.upload({
      ...file,
      originalName: '../../a b.png',
    });

    expect(result.url).toMatch(
      /^https:\/\/cdn\.example\.com\/photos\/\d+-__a_b\.png$/,
    );
  });

  it('deletes an object by key', async () => {
    const { service, send } = makeService();
    send.mockResolvedValue({});

    await service.delete('avatars/x.png');

    expect(DeleteObjectCommand).toHaveBeenCalledWith({
      Bucket: 'my-bucket',
      Key: 'avatars/x.png',
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('sanitizes the key before deleting', async () => {
    const { service, send } = makeService();
    send.mockResolvedValue({});

    await service.delete('avatars/../secret.png');

    const [command] = (DeleteObjectCommand as unknown as jest.Mock).mock
      .calls[0] as [{ Bucket: string; Key: string }];
    expect(command.Key).not.toContain('..');
  });

  it('logs and swallows delete failures', async () => {
    const { service, send } = makeService();
    send.mockRejectedValueOnce(new Error('NoSuchKey'));
    const logSpy = jest.spyOn(
      (service as unknown as S3ServiceInternals).logger,
      'error',
    );

    await expect(service.delete('avatars/x.png')).resolves.toBeUndefined();
    expect(logSpy).toHaveBeenCalled();
  });

  it('returns the configured public URL', () => {
    const service = new S3StorageService(makeConfig());
    expect(service.getPublicUrl()).toBe('https://cdn.example.com');
  });

  it('creates a signed URL with the default expiration', async () => {
    const { service } = makeService();

    await expect(service.getSignedUrl('avatars/photo.png')).resolves.toBe(
      'https://signed.example.com',
    );
    expect(GetObjectCommand).toHaveBeenCalledWith({
      Bucket: 'my-bucket',
      Key: 'avatars/photo.png',
    });
    expect(getSignedUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(GetObjectCommand),
      { expiresIn: 900 },
    );
  });

  it.each([5000, 0])(
    'clamps the signed URL expiration from %p',
    async (value) => {
      const { service } = makeService();

      await service.getSignedUrl('avatars/photo.png', value);

      expect(getSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.any(GetObjectCommand),
        { expiresIn: value === 0 ? 1 : 900 },
      );
    },
  );

  it.each([
    '',
    '/avatars/x.png',
    'avatars/../secret.png',
    'avatars\\..\\secret.png',
  ])('rejects an invalid signed URL key %p', (key) => {
    const { service } = makeService();

    expect(() => service.getSignedUrl(key)).toThrow('Invalid storage key');
    expect(getSignedUrl).not.toHaveBeenCalled();
  });
});
