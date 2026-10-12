import { ApiProperty } from '@nestjs/swagger';
import type { ICondominium } from '@condo-app/shared-types';

export class CondominiumResponseDto implements ICondominium {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  address!: string;

  @ApiProperty({ required: false })
  cnpj?: string;
}
