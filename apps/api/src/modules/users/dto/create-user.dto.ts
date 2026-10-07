import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  ValidateIf,
} from 'class-validator';
import { CondominiumRole, GlobalRole } from '@condo-app/shared-types';
import type { ICreateUserInput } from '@condo-app/shared-types';
import { ValidateCondominiumScope } from '../../../common/validators/condominium-scope.validator';

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

/**
 * `platformRole` e `condominiumId` são mutuamente exclusivos (ver
 * `docs/plans/MULTI_CONDOMINIUM_PLAN.md` §4):
 *
 * - `PLATFORM_ADMIN` e `WORKER` proíbem `condominiumId` (decisão 4.1)
 * - sem `platformRole`, `condominiumId` é obrigatório e `role` (default
 *   `RESIDENT`) vai para o vínculo
 *
 * Validado aqui, no DTO, e não no service: o erro chega ao cliente como 400
 * em vez de virar regra espalhada por dois lugares.
 *
 * `condominiumId` tem a regra inteira num validador só — ver
 * `ValidateCondominiumScope` para por que `@ValidateIf` não dá conta.
 *
 * `companyId` do `WORKER` segue **sem obrigatoriedade** aqui: exigir empresa do
 * prestador depende da tabela de membrosia empresa↔prestador, que não existe
 * ainda (seção 4.1). O `update` já cobra, o `create` não — dívida conhecida.
 * O `@ValidateIf` abaixo também está invertido desde antes da divisão do enum:
 * ele só checa o formato de `companyId` quando o usuário **não** é `WORKER`.
 * Inofensivo enquanto a obrigatoriedade está adiada (o campo simplesmente não é
 * exigido de ninguém), mas o `WORKER` hoje escapa da validação de UUID — corrigir
 * junto com a regra de empresa, não antes.
 */
export class CreateUserDto implements ICreateUserInput {
  @ApiProperty({ example: 'John Doe' })
  @IsString()
  name!: string;

  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({
    example: 'S3nh@Forte',
    minLength: 8,
    description:
      'Mínimo 8 caracteres, com pelo menos 1 maiúscula, 1 minúscula e 1 dígito',
  })
  @Matches(PASSWORD_REGEX, {
    message:
      'A senha deve ter no mínimo 8 caracteres, com pelo menos 1 letra maiúscula, 1 minúscula e 1 dígito',
  })
  password!: string;

  @ApiPropertyOptional({
    enum: GlobalRole,
    nullable: true,
    description:
      'Role global. Omita (ou mande `null`) para criar morador/síndico. `null` também limpa o cargo global no update.',
  })
  @IsOptional()
  @IsEnum(GlobalRole)
  platformRole?: GlobalRole | null;

  @ApiPropertyOptional({
    enum: CondominiumRole,
    default: CondominiumRole.RESIDENT,
    description: 'Role no vínculo, quando não há platformRole',
  })
  @IsOptional()
  @IsEnum(CondominiumRole)
  role?: CondominiumRole;

  @ApiPropertyOptional({ example: 'uuid-v4-condominium-id' })
  @ValidateCondominiumScope()
  condominiumId?: string;

  @ApiPropertyOptional({ example: 'uuid-v4-company-id' })
  @ValidateIf((o: CreateUserDto) => o.platformRole !== GlobalRole.WORKER)
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @ApiPropertyOptional({
    default: true,
    description: 'Só no update: `false` desativa o acesso sem apagar nada.',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
