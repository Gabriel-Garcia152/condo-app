import type { UserRole } from '../enums/user-role.js'
import type { MembershipStatus } from '../enums/membership-status.js'

export interface IUser {
  id: string
  name: string
  email: string
  role: UserRole
  condominiumId: string | null
  membershipStatus?: MembershipStatus
  companyId?: string
  avatarUrl?: string | null
  isActive?: boolean
}
