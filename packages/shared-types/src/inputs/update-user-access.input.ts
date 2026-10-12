import type { MembershipStatus } from '../enums/membership-status.js'
import type { CondominiumRole } from '../enums/condominium-role.js'

export interface IUpdateUserAccessInput {
  status: MembershipStatus
  condominiumId?: string
  /** Role a gravar na membership ao aprovar. Default `RESIDENT`. */
  role?: CondominiumRole
}
