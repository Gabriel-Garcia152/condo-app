import { ApiProperty } from '@nestjs/swagger';
import { UserRole, MembershipStatus } from '@condo-app/shared-types';

export class MemberResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiProperty({ enum: MembershipStatus })
  status!: MembershipStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty({ nullable: true })
  approvedAt!: Date | null;
}
