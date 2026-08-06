import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { IFilterCondominiumInput } from '@condo-app/shared-types';

export class FilterCondominiumDto implements IFilterCondominiumInput {
  @ApiPropertyOptional({
    description: 'Busca por nome ou endereço do condomínio',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
