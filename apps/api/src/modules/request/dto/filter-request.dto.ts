import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { RequestStatus } from '@condo-app/shared-types';
import type { IFilterRequestInput } from '@condo-app/shared-types';

export class FilterRequestDto implements IFilterRequestInput {
  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  condominiumId?: string;
}
