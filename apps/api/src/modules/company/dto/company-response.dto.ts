import { ApiProperty } from '@nestjs/swagger';
import type { ICompany } from '@condo-app/shared-types';

export class CompanyResponseDto implements ICompany {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ example: '12345678000190' })
  cnpj!: string;
}
