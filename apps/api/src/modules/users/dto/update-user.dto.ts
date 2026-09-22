import { PartialType } from '@nestjs/swagger';
import { CreateUserDto } from './create-user.dto';
import type { IUpdateUserInput } from '@condo-app/shared-types';

export class UpdateUserDto
  extends PartialType(CreateUserDto)
  implements IUpdateUserInput {}
