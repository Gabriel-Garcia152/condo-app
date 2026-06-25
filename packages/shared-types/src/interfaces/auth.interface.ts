import type { UserRole } from '../enums/user-role.js'
import type { IUser } from './user.interface.js'

export interface IJwtPayload {
  sub: string
  email: string
  role: UserRole
  condominiumId: string
}

export interface ICurrentUser {
  id: string
  email: string
  role: UserRole
  condominiumId: string
}

export interface IAuthResponse {
  access_token: string
  user: IUser
}
