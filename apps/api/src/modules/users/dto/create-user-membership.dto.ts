import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { CondominiumRole } from '@condo-app/shared-types';
import type { ICreateUserMembershipInput } from '@condo-app/shared-types';

/**
 * Vínculo criado pelo administrador.
 *
 * Ao contrário do `join()`, que nasce `PENDING` e espera o condomínio receptor,
 * aqui quem autoriza é o admin: o vínculo entra `APPROVED` direto.
 */
export class CreateUserMembershipDto implements ICreateUserMembershipInput {
  @ApiProperty({ example: 'uuid-v4-condominium-id' })
  @IsUUID()
  condominiumId!: string;

  @ApiPropertyOptional({
    enum: CondominiumRole,
    default: CondominiumRole.RESIDENT,
  })
  @IsOptional()
  @IsEnum(CondominiumRole)
  role?: CondominiumRole;
}
