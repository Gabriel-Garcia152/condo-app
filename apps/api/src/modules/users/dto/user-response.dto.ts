import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '@condo-app/shared-types';
import type { IUser } from '@condo-app/shared-types';

export class UserResponseDto implements IUser {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiProperty()
  condominiumId!: string;

  @ApiPropertyOptional()
  companyId?: string;

  @ApiPropertyOptional()
  avatarUrl?: string | null;

  @ApiPropertyOptional()
  isActive?: boolean;
}
