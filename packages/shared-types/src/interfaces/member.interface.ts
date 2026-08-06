import type { UserRole } from '../enums/user-role.js'
import type { MembershipStatus } from '../enums/membership-status.js'

export interface IMember {
  id: string
  name: string
  email: string
  role: UserRole
  status: MembershipStatus
  createdAt: string
  approvedAt: string | null
}
