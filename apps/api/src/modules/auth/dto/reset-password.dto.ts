import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches } from 'class-validator';
import type { IResetPasswordInput } from '@condo-app/shared-types';

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export class ResetPasswordDto implements IResetPasswordInput {
  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ description: 'OTP de recuperação recebido por e-mail' })
  @IsString()
  token!: string;

  @ApiProperty({
    example: 'S3nh@Forte',
    minLength: 8,
    description:
      'Mínimo 8 caracteres, com pelo menos 1 maiúscula, 1 minúscula e 1 dígito',
  })
  @Matches(PASSWORD_REGEX, {
    message:
      'A senha deve ter no mínimo 8 caracteres, com pelo menos 1 letra maiúscula, 1 minúscula e 1 dígito',
  })
  password!: string;
}
