import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, Length, Matches } from 'class-validator';
import type { ICreateCompanyInput } from '@condo-app/shared-types';

export class CreateCompanyDto implements ICreateCompanyInput {
  @ApiProperty({ example: 'Alfa Manutenção' })
  @IsString()
  @IsNotEmpty()
  @Length(3, 50)
  name!: string;

  @ApiProperty({
    example: '12345678000190',
    description: 'CNPJ sem pontuação (14 dígitos)',
  })
  @IsString()
  @Matches(/^\d{14}$/, {
    message: 'CNPJ deve conter exatamente 14 dígitos numéricos',
  })
  cnpj!: string;
}
