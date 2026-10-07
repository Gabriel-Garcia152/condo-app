import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class SwitchCondominiumDto {
  @ApiProperty({ example: 'uuid-v4-condominium-id' })
  @IsUUID()
  condominiumId!: string;
}
