import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, MaxLength } from 'class-validator';
import type { ICreateRestrictionInput } from '@condo-app/shared-types';

export class CreateRestrictionDto implements Omit<
  ICreateRestrictionInput,
  'condominiumId'
> {
  @ApiPropertyOptional({ description: 'Empresa bloqueada (XOR com workerId)' })
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @ApiPropertyOptional({
    description: 'Prestador bloqueado (XOR com companyId)',
  })
  @IsOptional()
  @IsUUID()
  workerId?: string;

  @ApiPropertyOptional({ example: 'Relatos de atraso no último serviço' })
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}
