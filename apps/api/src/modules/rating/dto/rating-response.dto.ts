import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CondominiumRole } from '@condo-app/shared-types';
import type { IRating } from '@condo-app/shared-types';

export class RatingResponseDto implements IRating {
  @ApiProperty()
  id!: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  score!: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  comment?: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  requestId!: string;

  @ApiProperty()
  workerId!: string;

  @ApiPropertyOptional()
  workerName?: string;

  @ApiProperty()
  authorId!: string;

  @ApiProperty({ enum: CondominiumRole })
  authorRole!: CondominiumRole;
}
