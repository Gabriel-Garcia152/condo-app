import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateBudgetDto {
  @ApiProperty({ example: 450.0, description: 'Valor total do serviço (R$)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  price!: number;

  @ApiProperty({ example: 3, description: 'Prazo estimado em dias úteis' })
  @IsInt()
  @Min(1)
  estimatedDays!: number;

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Data prevista de início (opcional)',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiProperty({ example: 'Mão de obra + material básico' })
  @IsString()
  description!: string;
}
