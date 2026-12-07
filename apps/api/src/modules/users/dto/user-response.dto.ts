import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
  ServiceArea,
} from '@condo-app/shared-types';
import type { EffectiveRole, IUser } from '@condo-app/shared-types';

export class UserMembershipSummaryDto {
  @ApiProperty()
  condominiumId!: string;

  @ApiProperty()
  condominiumName!: string;

  @ApiProperty({ enum: CondominiumRole })
  role!: CondominiumRole;

  @ApiProperty({ enum: MembershipStatus })
  status!: MembershipStatus;
}

export class UserResponseDto implements IUser {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  /** Role efetiva: `platformRole` se houver, senão a da membership ativa. */
  @ApiProperty({
    enum: [...Object.values(GlobalRole), ...Object.values(CondominiumRole)],
  })
  role!: EffectiveRole;

  @ApiPropertyOptional({ enum: GlobalRole, nullable: true })
  platformRole?: GlobalRole | null;

  @ApiProperty({ type: String, nullable: true })
  condominiumId!: string | null;

  @ApiPropertyOptional({ enum: MembershipStatus })
  membershipStatus?: MembershipStatus;

  @ApiPropertyOptional({
    type: [UserMembershipSummaryDto],
    description: 'Vínculos aprovados. É o que o seletor de condomínio consome.',
  })
  memberships?: UserMembershipSummaryDto[];

  @ApiPropertyOptional({
    type: [UserMembershipSummaryDto],
    description:
      'Todos os vínculos, com status. Preenchido só pela rota de administração, que precisa enxergar pendentes e rejeitados; o usuário recebe só os aprovados em `memberships`.',
  })
  membershipsWithStatus?: UserMembershipSummaryDto[];

  @ApiPropertyOptional({
    description:
      'Prestador: id da empresa do vínculo ativo (CompanyMembership).',
  })
  companyId?: string;

  @ApiPropertyOptional()
  companyName?: string;

  @ApiPropertyOptional({ enum: ServiceArea })
  trade?: ServiceArea;

  @ApiPropertyOptional({ description: 'Média das avaliações (1–5, 1 casa).' })
  ratingAvg?: number;

  @ApiPropertyOptional()
  ratingCount?: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  avatarUrl?: string | null;

  @ApiPropertyOptional()
  isActive?: boolean;
}
