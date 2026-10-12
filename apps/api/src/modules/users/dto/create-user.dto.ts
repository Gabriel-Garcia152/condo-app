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
import {
  CondominiumRole,
  GlobalRole,
  ServiceArea,
} from '@condo-app/shared-types';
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
 * Prestador (`WORKER`) exige `companyId` (UUID) + `trade` + `phone` desde a
 * criação — o vínculo empresa↔prestador `CompanyMembership` é obrigatório
 * (revisão da decisão 4.1 no `WORKER_FLOW.md`). Para os demais papéis os campos
 * são ignorados e rejeitados no service se vierem preenchidos.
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

  @ApiPropertyOptional({
    example: 'uuid-v4-company-id',
    description:
      'Obrigatório para WORKER (vínculo de empresa válido). Proibido para os demais papéis.',
  })
  @ValidateIf((o: CreateUserDto) => o.platformRole === GlobalRole.WORKER)
  @IsUUID(undefined, { message: 'companyId deve ser um UUID válido' })
  companyId?: string;

  @ApiPropertyOptional({
    enum: ServiceArea,
    description: 'Área do prestador. Obrigatória para WORKER.',
  })
  @ValidateIf((o: CreateUserDto) => o.platformRole === GlobalRole.WORKER)
  @IsEnum(ServiceArea, { message: 'trade deve ser uma área de serviço válida' })
  trade?: ServiceArea;

  @ApiPropertyOptional({
    example: '11999990000',
    description: 'Telefone público do prestador.',
  })
  @IsOptional()
  @Matches(/^\+?[\d\s().-]{8,20}$/, { message: 'Telefone inválido' })
  phone?: string;

  @ApiPropertyOptional({
    default: true,
    description: 'Só no update: `false` desativa o acesso sem apagar nada.',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
