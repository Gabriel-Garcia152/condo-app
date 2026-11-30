import { ConfigService } from '@nestjs/config';
import { LocalStorageService } from './local-storage.service';
import * as fs from 'fs/promises';
import * as path from 'path';

jest.mock('fs/promises', () => ({
  mkdir: jest.fn().mockResolvedValue(undefined),
  writeFile: jest.fn().mockResolvedValue(undefined),
  unlink: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('path', () => {
  const actual = jest.requireActual<typeof import('path')>('path');
  return {
    ...actual,
    resolve: jest.fn((...args: string[]) => actual.resolve(...args)),
  };
});

function makeConfig(publicUrl?: string) {
  return {
    getOrThrow: jest.fn((key: string) => {
      if (key === 'UPLOAD_DIR') return '/tmp/uploads';
      if (key === 'SUPABASE_JWT_SECRET') return 'test-signing-secret';
      throw new Error(`Missing config ${key}`);
    }),
    get: jest.fn((key: string) =>
      key === 'LOCAL_PUBLIC_URL' ? publicUrl : undefined,
    ),
  } as unknown as ConfigService;
}

const file = {
  folder: 'avatars',
  originalName: 'my photo.png',
  buffer: Buffer.from('fake-image-bytes'),
  mimeType: 'image/png',
};

describe('LocalStorageService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(new LocalStorageService(makeConfig())).toBeDefined();
  });

  it('falls back to the default public URL', () => {
    const service = new LocalStorageService(makeConfig());
    expect(service.getPublicUrl()).toBe('http://localhost:3000/uploads');
  });

  it('uses the configured public URL', () => {
    const service = new LocalStorageService(
      makeConfig('https://media.example.com/uploads'),
    );
    expect(service.getPublicUrl()).toBe('https://media.example.com/uploads');
  });

  it('uploads a file and returns its public URL', async () => {
    const service = new LocalStorageService(makeConfig());

    const result = await service.upload(file);

    expect(fs.mkdir).toHaveBeenCalledWith('/tmp/uploads/avatars', {
      recursive: true,
    });
    expect(fs.writeFile).toHaveBeenCalledTimes(1);
    expect(result.key).toMatch(/^avatars\/\d+-my_photo\.png$/);
    expect(result.url).toMatch(
      /^http:\/\/localhost:3000\/uploads\/avatars\/\d+-my_photo\.png$/,
    );
  });

  it('sanitizes the file name before writing', async () => {
    const service = new LocalStorageService(makeConfig());

    await service.upload({ ...file, originalName: '../../evil.png' });

    const [filePath] = (fs.writeFile as jest.Mock).mock.calls[0] as [string];
    expect(filePath).toContain('_evil.png');
    expect(filePath).not.toContain('..');
  });

  it('throws when the resolved directory escapes the upload dir', async () => {
    (path.resolve as jest.Mock).mockImplementationOnce(() => '/etc');
    const service = new LocalStorageService(makeConfig());

    await expect(service.upload(file)).rejects.toThrow(
      'Path traversal detected',
    );
  });

  it('throws when the resolved file path escapes the upload dir', async () => {
    const realResolve = (path.resolve as jest.Mock).getMockImplementation()!;
    (path.resolve as jest.Mock)
      .mockImplementationOnce(realResolve)
      .mockImplementationOnce(realResolve)
      .mockImplementationOnce(() => '/etc');
    const service = new LocalStorageService(makeConfig());

    await expect(service.upload(file)).rejects.toThrow(
      'Path traversal detected',
    );
  });

  it('deletes a file by key', async () => {
    const service = new LocalStorageService(makeConfig());

    await service.delete('avatars/x.png');

    expect(fs.unlink).toHaveBeenCalledWith('/tmp/uploads/avatars/x.png');
  });

  it('sanitizes the key before deleting', async () => {
    const service = new LocalStorageService(makeConfig());

    await service.delete('avatars/../secret.png');

    const [filePath] = (fs.unlink as jest.Mock).mock.calls[0] as [string];
    expect(filePath).not.toContain('..');
  });

  it('logs and swallows delete failures', async () => {
    (fs.unlink as jest.Mock).mockRejectedValueOnce(new Error('ENOENT'));
    const service = new LocalStorageService(makeConfig());
    const logSpy = jest.spyOn(service['logger'], 'error');

    await expect(service.delete('avatars/x.png')).resolves.toBeUndefined();
    expect(logSpy).toHaveBeenCalled();
  });

  it('creates a signed URL with the default expiration', async () => {
    const service = new LocalStorageService(makeConfig());
    const before = Math.floor(Date.now() / 1000);

    const url = await service.getSignedUrl('avatars/photo.png');
    const expires = Number(new URL(url).searchParams.get('expires'));

    expect(url).toContain('/avatars/photo.png?');
    expect(expires).toBeGreaterThanOrEqual(before + 900);
    expect(expires).toBeLessThanOrEqual(before + 901);
    expect(new URL(url).searchParams.get('signature')).toMatch(
      /^[a-f0-9]{64}$/,
    );
  });

  it.each([5000, 0])(
    'clamps the signed URL expiration from %p',
    async (value) => {
      const service = new LocalStorageService(makeConfig());
      const before = Math.floor(Date.now() / 1000);

      const url = await service.getSignedUrl('avatars/photo.png', value);
      const expires = Number(new URL(url).searchParams.get('expires'));

      expect(expires).toBeGreaterThanOrEqual(before + 1);
      expect(expires).toBeLessThanOrEqual(before + 900);
    },
  );

  it.each([
    '',
    '/avatars/x.png',
    'avatars/../secret.png',
    'avatars\\..\\secret.png',
  ])('rejects an invalid signed URL key %p', (key) => {
    const service = new LocalStorageService(makeConfig());

    expect(() => service.getSignedUrl(key)).toThrow('Invalid storage key');
  });
});
