import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { RequestStatus } from '@condo-app/shared-types';
import type { IUpdateStatusInput } from '@condo-app/shared-types';

export class UpdateStatusDto implements IUpdateStatusInput {
  @ApiProperty({ enum: RequestStatus })
  @IsEnum(RequestStatus)
  status!: RequestStatus;

  @ApiPropertyOptional({ example: 'Aprovado para orçamento' })
  @IsOptional()
  @IsString()
  comment?: string;
}
