import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '@condo-app/shared-types';

export class UserProspectResponseDto {
  @ApiProperty()
  userId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiProperty()
  condominiumId!: string;

  @ApiProperty()
  condominiumName!: string;

  @ApiProperty()
  requestedAt!: Date;
}
