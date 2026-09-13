import type { UserRole } from '../enums/user-role.js'
import type { IUser } from './user.interface.js'

export interface IJwtPayload {
  sub: string
  email: string
  role: UserRole
  condominiumId: string | null
  companyId?: string | null
  isActive?: boolean
}

export interface ICurrentUser {
  id: string
  email: string
  role: UserRole
  condominiumId: string | null
  companyId?: string | null
  isActive: boolean
}

export interface IAuthResponse {
  access_token: string
  refresh_token?: string
  user: IUser
}
