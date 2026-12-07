import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ICondominiumRestriction } from '@condo-app/shared-types';

export class RestrictionResponseDto implements ICondominiumRestriction {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  condominiumId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  companyId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  workerId?: string | null;

  @ApiPropertyOptional()
  companyName?: string;

  @ApiPropertyOptional()
  workerName?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  reason?: string | null;

  @ApiProperty()
  createdAt!: Date;
}
