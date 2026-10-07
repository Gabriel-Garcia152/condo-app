import { ApiProperty } from '@nestjs/swagger';
import { CondominiumRole } from '@condo-app/shared-types';
import type { IUserProspect } from '@condo-app/shared-types';

export class UserProspectResponseDto implements IUserProspect {
  @ApiProperty()
  userId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  /** Role do vínculo solicitado. */
  @ApiProperty({ enum: CondominiumRole })
  role!: CondominiumRole;

  @ApiProperty()
  condominiumId!: string;

  @ApiProperty()
  condominiumName!: string;

  @ApiProperty()
  requestedAt!: string;
}
