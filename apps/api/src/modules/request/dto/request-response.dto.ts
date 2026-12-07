import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ServiceArea, RequestStatus } from '@condo-app/shared-types';
import type { IRequest, IStatusHistoryEntry } from '@condo-app/shared-types';

class StatusHistoryEntry implements IStatusHistoryEntry {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ enum: RequestStatus, nullable: true })
  oldStatus?: RequestStatus;

  @ApiProperty({ enum: RequestStatus })
  newStatus!: RequestStatus;

  @ApiProperty()
  changedAt!: Date;

  @ApiPropertyOptional()
  comment?: string;
}

export class RequestResponseDto implements IRequest {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ enum: ServiceArea })
  area!: ServiceArea;

  @ApiProperty({ enum: RequestStatus })
  status!: RequestStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty()
  requesterId!: string;

  @ApiProperty()
  requesterName!: string;

  @ApiProperty()
  condominiumId!: string;

  @ApiPropertyOptional({ description: 'Prestador responsável (atribuído).' })
  assignedWorkerId?: string;

  @ApiPropertyOptional()
  assignedWorkerName?: string;

  @ApiPropertyOptional({ type: [StatusHistoryEntry] })
  history?: StatusHistoryEntry[];
}
