import { PasswordService } from './password.service';

describe('PasswordService', () => {
  let service: PasswordService;

  beforeEach(() => {
    service = new PasswordService();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('hashes a password so it is not stored in plain text', async () => {
    const hash = await service.hash('S3nh@Forte');
    expect(hash).not.toBe('S3nh@Forte');
    expect(hash).toContain('$2');
  });

  it('compares a password against a valid hash', async () => {
    const hash = await service.hash('S3nh@Forte');
    await expect(service.compare('S3nh@Forte', hash)).resolves.toBe(true);
  });

  it('rejects a password that does not match the hash', async () => {
    const hash = await service.hash('S3nh@Forte');
    await expect(service.compare('senha-errada', hash)).resolves.toBe(false);
  });
});
