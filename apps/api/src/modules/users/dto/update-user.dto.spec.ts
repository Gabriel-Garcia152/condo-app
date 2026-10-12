import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GlobalRole, ServiceArea } from '@condo-app/shared-types';
import { CreateUserDto } from './create-user.dto';
import { UpdateUserDto } from './update-user.dto';

const errorsOf = async (dto: object) => {
  const result = await validate(plainToInstance(UpdateUserDto, dto), {
    whitelist: true,
  });
  return result.flatMap((e) =>
    e.constraints ? Object.values(e.constraints) : [],
  );
};

describe('UpdateUserDto', () => {
  /**
   * Regressão: o DTO herdava de `CreateUserDto`, cujas regras de
   * `@ValidateIf` exigem `condominiumId` sempre que não há cargo global. No
   * PATCH isso rejeitava as duas operações mais comuns da tela de
   * administração — desativar e limpar cargo global — com um erro de formato
   * que não fazia sentido nenhum para quem chamou.
   */
  it('accepts a payload that only deactivates the user', async () => {
    await expect(errorsOf({ isActive: false })).resolves.toEqual([]);
  });

  it('accepts clearing the global role', async () => {
    await expect(errorsOf({ platformRole: null })).resolves.toEqual([]);
  });

  it('accepts promoting to a global role', async () => {
    await expect(
      errorsOf({ platformRole: GlobalRole.PLATFORM_ADMIN }),
    ).resolves.toEqual([]);
  });

  it('rejects an unknown global role', async () => {
    const errors = await errorsOf({ platformRole: 'ADMIN' });
    expect(errors).toHaveLength(1);
  });

  it('rejects a condominium that is not a uuid', async () => {
    const errors = await errorsOf({ condominiumId: 'condo1' });
    expect(errors).toHaveLength(1);
  });
});

describe('CreateUserDto', () => {
  const errorsOf = async (dto: object) => {
    const result = await validate(plainToInstance(CreateUserDto, dto), {
      whitelist: true,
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
  const uuid = '11111111-1111-4111-8111-111111111111';

  it('still requires a condominium when there is no global role', async () => {
    // O opposite do update: na criação o destino é obrigatório, senão o
    // usuário nasce sem escopo nenhum.
    const errors = await errorsOf(base);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('condominiumId');
  });

  it('accepts a global admin without a condominium', async () => {
    await expect(
      errorsOf({ ...base, platformRole: GlobalRole.PLATFORM_ADMIN }),
    ).resolves.toEqual([]);
  });

  it.each([GlobalRole.PLATFORM_ADMIN, GlobalRole.WORKER])(
    'rejects a condominium for a %s',
    async (platformRole) => {
      // Regressão: a propriedade tinha um `@ValidateIf` só, e com cargo global
      // a validação era pulada inteira — o cadastro nascia com o admin já
      // vinculado a um condomínio, que é a combinação que a §4.1 proíbe.
      // `POST /users` é aberto a síndico também, então o buraco não era só do
      // admin global.
      const errors = await errorsOf({
        ...base,
        platformRole,
        companyId: uuid,
        trade: ServiceArea.MASONRY,
        condominiumId: uuid,
      });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('condominiumId');
    },
  );

  it('rejects a provider that also claims a condominium', async () => {
    // A regra vale para os dois cargos: prestador não mora em condomínio
    // nenhum. Desde a revisão da decisão 4.1 o `WORKER` exige `companyId` +
    // `trade` (CompanyMembership real) na criação.
    const errors = await errorsOf({
      ...base,
      platformRole: GlobalRole.WORKER,
      companyId: uuid,
      trade: ServiceArea.MASONRY,
      condominiumId: uuid,
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('condominiumId');
  });
});
