import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ICondominiumRestriction } from '@condo-app/shared-types';

export class RestrictionResponseDto implements ICondominiumRestriction {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  condominiumId!: string;

  @ApiPropertyOptional()
  companyId?: string | null;

  @ApiPropertyOptional()
  workerId?: string | null;

  @ApiPropertyOptional()
  companyName?: string;

  @ApiPropertyOptional()
  workerName?: string;

  @ApiPropertyOptional()
  reason?: string | null;

  @ApiProperty()
  createdAt!: Date;
}
