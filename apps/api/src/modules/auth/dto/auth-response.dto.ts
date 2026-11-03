import { ApiProperty } from '@nestjs/swagger';
import type { IAuthResponse } from '@condo-app/shared-types';
import { UserResponseDto } from '../../users/dto/user-response.dto';

export class AuthResponseDto implements IAuthResponse {
  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;
}
