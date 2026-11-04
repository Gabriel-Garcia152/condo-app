import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from './register.dto';

const errorsOf = async (dto: object) => {
  const result = await validate(plainToInstance(RegisterDto, dto), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return result.flatMap((e) =>
    e.constraints ? Object.values(e.constraints) : [],
  );
};

const base = {
  name: 'Test User',
  email: 'test@example.com',
  password: 'S3nh@Forte',
};

describe('RegisterDto', () => {
  it('accepts a registration without condominium metadata', async () => {
    await expect(errorsOf(base)).resolves.toEqual([]);
  });

  it.each(['name', 'email', 'password'])('requires %s', async (field) => {
    const dto: Record<string, string> = { ...base };
    delete dto[field];

    const errors = await errorsOf(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects an invalid email', async () => {
    const errors = await errorsOf({ ...base, email: 'not-an-email' });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('email');
  });

  it('rejects a weak password', async () => {
    const errors = await errorsOf({ ...base, password: '123456' });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('senha');
  });

  it('rejects condominiumId sent by a legacy client', async () => {
    const errors = await errorsOf({
      ...base,
      condominiumId: '11111111-1111-4111-8111-111111111111',
    });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('condominiumId');
  });
});
