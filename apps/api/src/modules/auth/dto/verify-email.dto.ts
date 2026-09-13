import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString } from 'class-validator';
import type { IVerifyEmailInput } from '@condo-app/shared-types';

export class VerifyEmailDto implements IVerifyEmailInput {
  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ description: 'OTP de confirmação recebido por e-mail' })
  @IsString()
  token!: string;
}
