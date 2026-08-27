import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { MembershipStatus } from '@condo-app/shared-types';
import type { IUpdateUserAccessInput } from '@condo-app/shared-types';

export class UpdateUserAccessDto implements IUpdateUserAccessInput {
  @ApiProperty({ enum: MembershipStatus })
  @IsEnum(MembershipStatus)
  status!: MembershipStatus;

  @ApiPropertyOptional({
    description: 'Obrigatório para ADMIN; ignorado para SYNDIC',
  })
  @IsOptional()
  @IsUUID()
  condominiumId?: string;
}
