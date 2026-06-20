import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ServiceArea, RequestStatus } from '@prisma/client'

class StatusHistoryEntry {
  @ApiProperty()
  id!: string

  @ApiPropertyOptional()
  oldStatus?: RequestStatus

  @ApiProperty({ enum: RequestStatus })
  newStatus!: RequestStatus

  @ApiProperty()
  changedAt!: Date

  @ApiPropertyOptional()
  comment?: string
}

export class RequestResponseDto {
  @ApiProperty()
  id!: string

  @ApiProperty()
  title!: string

  @ApiProperty()
  description!: string

  @ApiProperty({ enum: ServiceArea })
  area!: ServiceArea

  @ApiProperty({ enum: RequestStatus })
  status!: RequestStatus

  @ApiProperty()
  createdAt!: Date

  @ApiProperty()
  updatedAt!: Date

  @ApiProperty()
  requesterId!: string

  @ApiProperty()
  condominiumId!: string

  @ApiPropertyOptional({ type: [StatusHistoryEntry] })
  history?: StatusHistoryEntry[]
}
