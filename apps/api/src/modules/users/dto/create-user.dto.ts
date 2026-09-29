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

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

/**
 * `platformRole` e `role` são mutuamente exclusivos (ver
 * `docs/plans/MULTI_CONDOMINIUM_PLAN.md` §4):
 *
 * - `WORKER` exige `companyId` e proíbe `condominiumId` — prestador atende
 *   vários condomínios e não é morador de nenhum
 * - `PLATFORM_ADMIN` proíbe `condominiumId` (decisão 4.1)
 * - sem `platformRole`, `condominiumId` é obrigatório e `role` (default
 *   `RESIDENT`) vai para o vínculo
 *
 * Validado aqui, no DTO, e não no service: o erro chega ao cliente como 400
 * em vez de virar regra espalhada por dois lugares.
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
  @ValidateIf((o: CreateUserDto) => !o.platformRole)
  @IsUUID()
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
