import { PartialType } from '@nestjs/swagger';
import type { IUpdateCompanyInput } from '@condo-app/shared-types';
import { CreateCompanyDto } from './create-company.dto';

export class UpdateCompanyDto
  extends PartialType(CreateCompanyDto)
  implements IUpdateCompanyInput {}
