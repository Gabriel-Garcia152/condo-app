import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { UserRole } from './user-role.enum'

export class UserResponseDto {
  @ApiProperty()
  id!: string

  @ApiProperty()
  name!: string

  @ApiProperty()
  email!: string

  @ApiProperty({ enum: UserRole })
  role!: UserRole

  @ApiProperty()
  condominiumId!: string

  @ApiPropertyOptional()
  companyId?: string
}
