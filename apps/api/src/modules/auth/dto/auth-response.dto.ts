import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { IAuthResponse } from '@condo-app/shared-types';
import { UserResponseDto } from '../../users/dto/user-response.dto';

export class AuthResponseDto implements IAuthResponse {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  access_token!: string;

  @ApiPropertyOptional()
  refresh_token?: string;

  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;
}
