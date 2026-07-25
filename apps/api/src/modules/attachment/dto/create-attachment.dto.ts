import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString } from 'class-validator';
import { AttachmentType } from '@condo-app/shared-types';

export class CreateAttachmentDto {
  @ApiProperty({ enum: AttachmentType })
  @IsEnum(AttachmentType)
  type!: AttachmentType;

  @ApiProperty()
  @IsString()
  requestId!: string;
}
