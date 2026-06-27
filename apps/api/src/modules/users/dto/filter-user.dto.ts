import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { UserRole } from '@condo-app/shared-types';
import type { IFilterUserInput } from '@condo-app/shared-types';

export class FilterUsersDto implements IFilterUserInput {
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  condominiumId?: string;
}
