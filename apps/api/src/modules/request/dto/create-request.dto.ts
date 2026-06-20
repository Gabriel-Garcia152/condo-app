import { ApiProperty } from '@nestjs/swagger'
import { IsString, IsNotEmpty, IsEnum, IsUUID, Length } from 'class-validator'
import { ServiceArea } from '@prisma/client'

export class CreateRequestDto {
  @ApiProperty({ example: 'Vazamento na pia do banheiro' })
  @IsString()
  @IsNotEmpty()
  @Length(3, 100)
  title!: string

  @ApiProperty({ example: 'A pia do banheiro está vazando água por baixo da torneira' })
  @IsString()
  @IsNotEmpty()
  description!: string

  @ApiProperty({ enum: ServiceArea, example: 'HYDRAULIC' })
  @IsEnum(ServiceArea)
  area!: ServiceArea

  @ApiProperty({ example: 'uuid-do-condominio' })
  @IsUUID()
  condominiumId!: string
}
