import type { UserRole } from '../enums/user-role.js'

export interface IUserProspect {
  userId: string
  name: string
  email: string
  role: UserRole
  condominiumId: string
  condominiumName: string
  requestedAt: string
}