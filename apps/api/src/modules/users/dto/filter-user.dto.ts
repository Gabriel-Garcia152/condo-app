import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { CondominiumRole, GlobalRole } from '@condo-app/shared-types';
import type { IFilterUserInput } from '@condo-app/shared-types';

/** Os dois filtros são independentes: um busca role de condomínio, o outro role global. */
export class FilterUsersDto implements IFilterUserInput {
  @ApiPropertyOptional({ enum: CondominiumRole })
  @IsOptional()
  @IsEnum(CondominiumRole)
  role?: CondominiumRole;

  @ApiPropertyOptional({ enum: GlobalRole })
  @IsOptional()
  @IsEnum(GlobalRole)
  platformRole?: GlobalRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  condominiumId?: string;
}
