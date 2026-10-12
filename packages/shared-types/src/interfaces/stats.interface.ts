import type { RequestStatus } from '../enums/request-status.js'
import type { ServiceArea } from '../enums/service-area.js'
import type { MembershipStatus } from '../enums/membership-status.js'
import type { CondominiumRole } from '../enums/condominium-role.js'

export interface IRequestStats {
  total: number
  byStatus: Partial<Record<RequestStatus, number>>
  byArea: Partial<Record<ServiceArea, number>>
}

export interface IUserStats {
  total: number
  byMembershipStatus: Partial<Record<MembershipStatus, number>>
  /**
   * Moradores e síndicos do condomínio, contados pela role **do vínculo**.
   * Quem tem `platformRole` não entra nestas contagens.
   */
  byCondominiumRole: Partial<Record<CondominiumRole, number>>
}

export interface IDashboardStats {
  requests: IRequestStats
  users: IUserStats
}