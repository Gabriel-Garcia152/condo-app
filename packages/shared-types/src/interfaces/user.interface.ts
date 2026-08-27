import type { UserRole } from '../enums/user-role.js'

export interface IUser {
  id: string
  name: string
  email: string
  role: UserRole
  condominiumId: string
  companyId?: string
  avatarUrl?: string | null
  isActive?: boolean
}
