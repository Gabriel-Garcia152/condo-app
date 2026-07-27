import type { UserRole } from '../enums/user-role.js'

export interface IFilterUserInput {
  role?: UserRole
  condominiumId?: string
}
