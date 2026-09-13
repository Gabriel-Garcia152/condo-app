import { ApiProperty } from '@nestjs/swagger';
import type { IRegisterResult } from '@condo-app/shared-types';

export class RegisterResultDto implements IRegisterResult {
  @ApiProperty({ example: 'john@example.com' })
  email!: string;

  @ApiProperty({
    example: 'Verifique sua caixa de entrada para confirmar o e-mail',
  })
  message!: string;
}
