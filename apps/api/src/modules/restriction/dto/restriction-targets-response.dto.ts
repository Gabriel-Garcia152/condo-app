import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ServiceArea } from '@condo-app/shared-types';

export class WorkerTargetDto {
  @ApiProperty({ example: 'uuid-do-prestador' })
  id!: string;

  @ApiProperty({ example: 'João da Silva' })
  name!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '11999990000',
  })
  phone!: string | null;

  @ApiPropertyOptional({ enum: ServiceArea })
  trade?: ServiceArea;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 4.5 })
  ratingAvg?: number | null;

  @ApiProperty({ example: 7 })
  ratingCount!: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'uuid-da-empresa',
  })
  companyId?: string | null;

  @ApiPropertyOptional({ example: 'Alfa Manutenção' })
  companyName?: string;
}

export class CompanyTargetDto {
  @ApiProperty({ example: 'uuid-da-empresa' })
  id!: string;

  @ApiProperty({ example: 'Alfa Manutenção' })
  name!: string;
}

export class RestrictionTargetsDto {
  @ApiProperty({
    type: [WorkerTargetDto],
    description: 'Prestadores que já interagiram com o condomínio',
  })
  workers!: WorkerTargetDto[];

  @ApiProperty({
    type: [CompanyTargetDto],
    description: 'Empresas desses prestadores',
  })
  companies!: CompanyTargetDto[];
}
