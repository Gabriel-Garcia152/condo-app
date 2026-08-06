import { ApiProperty } from '@nestjs/swagger';
import { MembershipStatus } from '@condo-app/shared-types';

export class JoinCondominiumResponseDto {
  @ApiProperty({ enum: MembershipStatus })
  status!: MembershipStatus;
}
