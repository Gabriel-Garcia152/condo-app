import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';
import type { IForgotPasswordInput } from '@condo-app/shared-types';

export class ForgotPasswordDto implements IForgotPasswordInput {
  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  email!: string;
}
