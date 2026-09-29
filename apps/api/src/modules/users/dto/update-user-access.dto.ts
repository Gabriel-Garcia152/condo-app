import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { CondominiumRole, MembershipStatus } from '@condo-app/shared-types';
import type { IUpdateUserAccessInput } from '@condo-app/shared-types';

export class UpdateUserAccessDto implements IUpdateUserAccessInput {
  @ApiProperty({ enum: MembershipStatus })
  @IsEnum(MembershipStatus)
  status!: MembershipStatus;

  @ApiPropertyOptional({
    description: 'Obrigatório para SYNDIC; opcional para PLATFORM_ADMIN',
  })
  @IsOptional()
  @IsUUID()
  condominiumId?: string;

  @ApiPropertyOptional({
    enum: CondominiumRole,
    default: CondominiumRole.RESIDENT,
    description: 'Role a gravar no vínculo ao aprovar',
  })
  @IsOptional()
  @IsEnum(CondominiumRole)
  role?: CondominiumRole;
}
