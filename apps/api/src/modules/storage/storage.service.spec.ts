import { ConfigService } from '@nestjs/config';
import { StorageServiceFacade } from './storage.service';
import { LocalStorageService } from './local-storage.service';
import { S3StorageService } from './s3-storage.service';

jest.mock('./local-storage.service', () => ({
  LocalStorageService: jest.fn(),
}));
jest.mock('./s3-storage.service', () => ({
  S3StorageService: jest.fn(),
}));

const mockLocal = {
  upload: jest.fn(),
  delete: jest.fn(),
  getPublicUrl: jest.fn(),
};

const mockS3 = {
  upload: jest.fn(),
  delete: jest.fn(),
  getPublicUrl: jest.fn(),
};

function makeFacade(driver: string): StorageServiceFacade {
  const config = {
    getOrThrow: jest.fn().mockReturnValue(driver),
  } as unknown as ConfigService;
  return new StorageServiceFacade(config);
}

const file = {
  folder: 'photos',
  originalName: 'a.png',
  buffer: Buffer.from('bytes'),
  mimeType: 'image/png',
};

describe('StorageServiceFacade', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (LocalStorageService as jest.Mock).mockImplementation(() => mockLocal);
    (S3StorageService as jest.Mock).mockImplementation(() => mockS3);
  });

  it('should be defined', () => {
    expect(makeFacade('local')).toBeDefined();
  });

  it('instantiates the local driver when STORAGE_DRIVER is local', () => {
    makeFacade('local');

    expect(LocalStorageService).toHaveBeenCalledTimes(1);
    expect(S3StorageService).not.toHaveBeenCalled();
  });

  it('instantiates the S3 driver when STORAGE_DRIVER is not local', () => {
    makeFacade('s3');

    expect(S3StorageService).toHaveBeenCalledTimes(1);
    expect(LocalStorageService).not.toHaveBeenCalled();
  });

  it('delegates upload to the selected driver', async () => {
    mockLocal.upload.mockResolvedValue({
      url: 'https://x/u.png',
      key: 'u.png',
    });
    const facade = makeFacade('local');

    await expect(facade.upload(file)).resolves.toEqual({
      url: 'https://x/u.png',
      key: 'u.png',
    });
    expect(mockLocal.upload).toHaveBeenCalledWith(file);
  });

  it('delegates delete to the selected driver', async () => {
    mockS3.delete.mockResolvedValue(undefined);
    const facade = makeFacade('s3');

    await expect(facade.delete('photos/u.png')).resolves.toBeUndefined();
    expect(mockS3.delete).toHaveBeenCalledWith('photos/u.png');
  });

  it('delegates getPublicUrl to the selected driver', () => {
    mockLocal.getPublicUrl.mockReturnValue('http://localhost:3000/uploads');
    const facade = makeFacade('local');

    expect(facade.getPublicUrl()).toBe('http://localhost:3000/uploads');
    expect(mockLocal.getPublicUrl).toHaveBeenCalled();
  });
});
