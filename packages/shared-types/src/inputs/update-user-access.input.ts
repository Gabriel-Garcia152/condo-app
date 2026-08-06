import type { MembershipStatus } from '../enums/membership-status.js'

export interface IUpdateUserAccessInput {
  status: MembershipStatus
  condominiumId?: string
}
