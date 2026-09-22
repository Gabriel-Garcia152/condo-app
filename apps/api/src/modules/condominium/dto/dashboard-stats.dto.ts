import { ApiProperty } from '@nestjs/swagger';
import {
  RequestStatus,
  ServiceArea,
  MembershipStatus,
  UserRole,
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

  @ApiProperty(COUNT_MAP_API)
  byRole!: Partial<Record<UserRole, number>>;
}

export class DashboardStatsDto implements IDashboardStats {
  @ApiProperty({ type: RequestStatsDto })
  requests!: RequestStatsDto;

  @ApiProperty({ type: UserStatsDto })
  users!: UserStatsDto;
}
