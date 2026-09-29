import type { CondominiumRole } from '../enums/condominium-role.js'

export interface IUserProspect {
  userId: string
  name: string
  email: string
  role: CondominiumRole
  condominiumId: string
  condominiumName: string
  requestedAt: string
}