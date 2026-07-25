import { ApiProperty } from '@nestjs/swagger';
import { AttachmentType } from '@condo-app/shared-types';

export class AttachmentResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  url!: string;

  @ApiProperty({ enum: AttachmentType })
  type!: AttachmentType;

  @ApiProperty()
  originalName!: string;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty()
  size!: number;

  @ApiProperty()
  uploadedAt!: Date;

  @ApiProperty()
  requestId!: string;
}
