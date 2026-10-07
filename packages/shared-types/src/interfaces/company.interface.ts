import type { ServiceArea } from '../enums/service-area.js'

export interface ICompany {
  id: string
  name: string
  cnpj: string
}

export interface ICompanyMembership {
  id: string
  userId: string
  companyId: string
  trade: ServiceArea
  ratingAvg?: number | null
  ratingCount: number
}

export interface ICondominiumRestriction {
  id: string
  condominiumId: string
  companyId?: string | null
  workerId?: string | null
  companyName?: string
  workerName?: string
  reason?: string | null
  createdAt: Date
}

export interface ICreateRestrictionInput {
  condominiumId: string
  companyId?: string
  workerId?: string
  reason?: string
}