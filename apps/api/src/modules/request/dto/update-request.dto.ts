import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsNotEmpty, Length } from 'class-validator';
import type { IUpdateRequestInput } from '@condo-app/shared-types';

export class UpdateRequestDto implements IUpdateRequestInput {
  @ApiPropertyOptional({ example: 'Vazamento na pia do banheiro' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Length(3, 100)
  title?: string;

  @ApiPropertyOptional({
    example: 'A pia do banheiro está vazando água por baixo da torneira',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  description?: string;
}
