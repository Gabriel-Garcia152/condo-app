import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { RequestStatus, ServiceArea } from '@condo-app/shared-types';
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

  @ApiPropertyOptional({ enum: ServiceArea })
  @IsOptional()
  @IsEnum(ServiceArea)
  area?: ServiceArea;

  @ApiPropertyOptional({
    description:
      'Se true, retorna apenas as solicitações do usuário autenticado',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined ? undefined : value === true || value === 'true',
  )
  @IsBoolean()
  mine?: boolean;
}
