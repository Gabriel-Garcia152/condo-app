import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GlobalRole } from '@condo-app/shared-types';
import { ValidateCondominiumScope } from './condominium-scope.validator';

class ScopePayload {
  @ValidateCondominiumScope()
  condominiumId?: string | null;

  platformRole?: string | null;
}

const errorsOf = async (dto: object) => {
  const result = await validate(plainToInstance(ScopePayload, dto));
  return result.flatMap((error) =>
    error.constraints ? Object.values(error.constraints) : [],
  );
};

describe('ValidateCondominiumScope', () => {
  const uuid = '11111111-1111-4111-8111-111111111111';

  it('accepts a global role without condominium', async () => {
    await expect(
      errorsOf({ platformRole: GlobalRole.PLATFORM_ADMIN }),
    ).resolves.toEqual([]);
  });

  it('rejects a global role with a condominium', async () => {
    const errors = await errorsOf({
      platformRole: GlobalRole.PLATFORM_ADMIN,
      condominiumId: uuid,
    });

    expect(errors).toContain(
      'condominiumId não pode ser informado quando há platformRole',
    );
  });

  it('accepts a valid UUID without a global role', async () => {
    await expect(errorsOf({ condominiumId: uuid })).resolves.toEqual([]);
  });

  it.each([undefined, null, ''])(
    'requires a condominium when the value is %p',
    async (condominiumId) => {
      const errors = await errorsOf({ condominiumId });

      expect(errors).toContain(
        'condominiumId é obrigatório quando não há platformRole',
      );
    },
  );

  it('rejects a malformed UUID', async () => {
    const errors = await errorsOf({ condominiumId: 'condo1' });

    expect(errors).toContain('condominiumId deve ser um UUID válido');
  });

  it('treats a null global role as absent', async () => {
    await expect(
      errorsOf({ platformRole: null, condominiumId: uuid }),
    ).resolves.toEqual([]);
  });
});
