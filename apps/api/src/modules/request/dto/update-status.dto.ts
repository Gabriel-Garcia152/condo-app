import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsEnum, IsOptional, IsString } from 'class-validator'
import { RequestStatus } from '@prisma/client'

export class UpdateStatusDto {
  @ApiProperty({ enum: RequestStatus })
  @IsEnum(RequestStatus)
  status!: RequestStatus

  @ApiPropertyOptional({ example: 'Aprovado para orçamento' })
  @IsOptional()
  @IsString()
  comment?: string
}
