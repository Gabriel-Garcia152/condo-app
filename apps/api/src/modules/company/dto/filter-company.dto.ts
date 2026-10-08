import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class FilterCompanyDto {
  @ApiPropertyOptional({
    description: 'Busca por nome ou CNPJ da empresa',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
