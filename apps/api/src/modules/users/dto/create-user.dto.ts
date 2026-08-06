import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { UserRole } from '@condo-app/shared-types';
import type { ICreateUserInput } from '@condo-app/shared-types';

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export class CreateUserDto implements ICreateUserInput {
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
  @Matches(PASSWORD_REGEX, {
    message:
      'A senha deve ter no mínimo 8 caracteres, com pelo menos 1 letra maiúscula, 1 minúscula e 1 dígito',
  })
  password!: string;

  @ApiProperty({ enum: UserRole, example: UserRole.RESIDENT })
  @IsEnum(UserRole)
  role!: UserRole;

  @ApiPropertyOptional({ example: 'uuid-v4-condominium-id' })
  @IsOptional()
  @IsUUID()
  condominiumId?: string;

  @ApiPropertyOptional({ example: 'uuid-v4-company-id' })
  @IsOptional()
  @IsUUID()
  companyId?: string;
}
