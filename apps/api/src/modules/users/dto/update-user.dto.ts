import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { CondominiumRole, GlobalRole } from '@condo-app/shared-types';
import type { IUpdateUserInput } from '@condo-app/shared-types';

/**
 * Atualização parcial de usuário.
 *
 * Não pode simplesmente ser `PartialType(CreateUserDto)`: as regras de
 * `@ValidateIf` do create existem porque a criação exige um destino — sem
 * cargo global, `condominiumId` é obrigatório. Em um PATCH isso vira armadilha:
 * `{ platformRole: null }` (limpar o cargo global) e `{ isActive: false }`
 * (desativar) não mandam `condominiumId`, e a herança rejeitaria os dois com
 * "condominiumId must be a UUID" — justamente as duas operações que a tela de
 * administração faz o tempo todo.
 *
 * A exclusividade que o create garante aqui é conferida no service, com uma
 * mensagem que diz o que falta, e não por validação de formato.
 */
export class UpdateUserDto implements IUpdateUserInput {
  @ApiPropertyOptional()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  password?: string;

  @ApiPropertyOptional({
    enum: GlobalRole,
    nullable: true,
    description: '`null` limpa o cargo global.',
  })
  @IsOptional()
  @IsEnum(GlobalRole)
  platformRole?: GlobalRole | null;

  @ApiPropertyOptional({ enum: CondominiumRole })
  @IsOptional()
  @IsEnum(CondominiumRole)
  role?: CondominiumRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  condominiumId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  companyId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  isActive?: boolean;
}
