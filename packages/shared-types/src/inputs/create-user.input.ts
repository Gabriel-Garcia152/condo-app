import type { UserRole } from '../enums/user-role.js'

export interface ICreateUserInput {
  name: string
  email: string
  password: string
  role: UserRole
  condominiumId?: string
  companyId?: string
}
