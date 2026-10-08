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

/** Alvo de bloqueio do tipo prestador (decisão 8), para a tela do síndico. */
export interface IWorkerSummary {
  id: string
  name: string
  phone?: string | null
  trade?: ServiceArea
  ratingAvg?: number | null
  ratingCount: number
  companyId?: string | null
  companyName?: string
}

/** Alvo de bloqueio do tipo empresa (decisão 8), para a tela do síndico. */
export interface ICompanySummary {
  id: string
  name: string
}

/** Lista de alvos de bloqueio de um condomínio (ctx da tela "Bloqueios"). */
export interface IRestrictionTargets {
  workers: IWorkerSummary[]
  companies: ICompanySummary[]
}