import { ApiProperty } from '@nestjs/swagger'

export class CondominiumResponseDto {
  @ApiProperty()
  id!: string

  @ApiProperty()
  name!: string

  @ApiProperty()
  address!: string
}