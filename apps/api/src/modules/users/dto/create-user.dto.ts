import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';
import { UserRole } from '@condo-app/shared-types';
import type { ICreateUserInput } from '@condo-app/shared-types';

export class CreateUserDto implements ICreateUserInput {
  @ApiProperty({ example: 'John Doe' })
  @IsString()
  name!: string;

  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'password123', minLength: 6 })
  @MinLength(6)
  password!: string;

  @ApiProperty({ enum: UserRole, example: UserRole.RESIDENT })
  @IsEnum(UserRole)
  role!: UserRole;

  @ApiProperty({ example: 'uuid-v4-condominium-id' })
  @IsUUID()
  condominiumId!: string;

  @ApiPropertyOptional({ example: 'uuid-v4-company-id' })
  @IsOptional()
  @IsUUID()
  companyId?: string;
}
