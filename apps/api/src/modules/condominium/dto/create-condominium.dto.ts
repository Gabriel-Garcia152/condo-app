import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, Length, Matches } from 'class-validator';
import type { ICreateCondominiumInput } from '@condo-app/shared-types';

export class CreateCondominiumDto implements ICreateCondominiumInput {
  @ApiProperty({ example: 'Residencial das Flores' })
  @IsString()
  @IsNotEmpty()
  @Length(3, 50)
  name!: string;

  @ApiProperty({
    example: '12345678000195',
    description: 'CNPJ sem pontuação (14 dígitos)',
  })
  @IsString()
  @Matches(/^\d{14}$/, {
    message: 'CNPJ deve conter exatamente 14 dígitos numéricos',
  })
  cnpj!: string;

  @ApiProperty({ example: 'Rua das Palmeiras, 123 - São Paulo/SP' })
  @IsString()
  @IsNotEmpty()
  address!: string;
}
