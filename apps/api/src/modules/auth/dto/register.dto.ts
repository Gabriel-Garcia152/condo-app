import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches } from 'class-validator';
import type { IRegisterInput } from '@condo-app/shared-types';
import {
  PASSWORD_MESSAGE,
  PASSWORD_REGEX,
} from '../../../common/validators/password.constants';

export class RegisterDto implements IRegisterInput {
  @ApiProperty({ example: 'John Doe' })
  @IsString()
  name!: string;

  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({
    example: 'S3nh@Forte',
    minLength: 8,
    description:
      'Mínimo 8 caracteres, com pelo menos 1 maiúscula, 1 minúscula e 1 dígito',
  })
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password!: string;
}
