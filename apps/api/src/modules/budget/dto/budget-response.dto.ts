import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BudgetStatus, ServiceArea } from '@condo-app/shared-types';
import type { IBudget } from '@condo-app/shared-types';

export class BudgetResponseDto implements IBudget {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 450.0 })
  price!: number;

  @ApiProperty({ example: 3 })
  estimatedDays!: number;

  @ApiPropertyOptional({
    type: String,
    example: '2026-11-01',
    nullable: true,
  })
  startDate?: string | null;

  @ApiProperty()
  description!: string;

  @ApiProperty({ enum: BudgetStatus })
  status!: BudgetStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  requestId!: string;

  @ApiProperty()
  workerId!: string;

  @ApiPropertyOptional()
  workerName?: string;

  /** Contato público do prestador (decisão 9): exposto aos que enxergam o orçamento. */
  @ApiPropertyOptional({ type: String, nullable: true })
  workerPhone?: string | null;

  @ApiPropertyOptional({ enum: ServiceArea })
  workerTrade?: ServiceArea;

  @ApiPropertyOptional({ type: Number, nullable: true })
  workerRatingAvg?: number;

  @ApiPropertyOptional()
  workerRatingCount?: number;

  /** Empresa do prestador (decisão 8): origem do bloqueio por empresa. */
  @ApiPropertyOptional()
  workerCompanyId?: string;

  @ApiPropertyOptional()
  workerCompanyName?: string;
}
