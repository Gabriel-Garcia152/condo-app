import { ApiProperty } from '@nestjs/swagger';
import { CondominiumRole, MembershipStatus } from '@condo-app/shared-types';

export class MemberResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  /** Role do vínculo neste condomínio, não a global do usuário. */
  @ApiProperty({ enum: CondominiumRole })
  role!: CondominiumRole;

  @ApiProperty({ enum: MembershipStatus })
  status!: MembershipStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  approvedAt!: Date | null;
}
