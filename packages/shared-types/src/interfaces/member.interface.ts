import type { CondominiumRole } from '../enums/condominium-role.js'
import type { MembershipStatus } from '../enums/membership-status.js'

export interface IMember {
  id: string
  name: string
  email: string
  role: CondominiumRole
  status: MembershipStatus
  createdAt: string
  approvedAt: string | null
}
