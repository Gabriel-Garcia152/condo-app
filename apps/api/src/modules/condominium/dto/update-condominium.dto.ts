import { PartialType } from '@nestjs/swagger';
import type { IUpdateCondominiumInput } from '@condo-app/shared-types';
import { CreateCondominiumDto } from './create-condominium.dto';

export class UpdateCondominiumDto
  extends PartialType(CreateCondominiumDto)
  implements IUpdateCondominiumInput {}
