import { ApiProperty } from '@nestjs/swagger';
import {
  CondominiumRole,
  MembershipStatus,
  RequestStatus,
  ServiceArea,
} from '@condo-app/shared-types';
import type {
  IDashboardStats,
  IRequestStats,
  IUserStats,
} from '@condo-app/shared-types';

const COUNT_MAP_API = {
  type: 'object',
  additionalProperties: { type: 'integer' },
} as const;

export class RequestStatsDto implements IRequestStats {
  @ApiProperty()
  total!: number;

  @ApiProperty(COUNT_MAP_API)
  byStatus!: Partial<Record<RequestStatus, number>>;

  @ApiProperty(COUNT_MAP_API)
  byArea!: Partial<Record<ServiceArea, number>>;
}

export class UserStatsDto implements IUserStats {
  @ApiProperty()
  total!: number;

  @ApiProperty(COUNT_MAP_API)
  byMembershipStatus!: Partial<Record<MembershipStatus, number>>;

  /**
   * Roles por **vínculo**. Quem tem `platformRole` não conta como morador nem
   * síndico do condomínio.
   */
  @ApiProperty(COUNT_MAP_API)
  byCondominiumRole!: Partial<Record<CondominiumRole, number>>;
}

export class DashboardStatsDto implements IDashboardStats {
  @ApiProperty({ type: RequestStatsDto })
  requests!: RequestStatsDto;

  @ApiProperty({ type: UserStatsDto })
  users!: UserStatsDto;
}
