import type { BudgetStatus } from '../enums/budget-status.js'
import type { ServiceArea } from '../enums/service-area.js'

export interface IBudget {
  id: string
  price: number
  estimatedDays: number
  startDate?: string | null
  description: string
  status: BudgetStatus
  createdAt: Date
  requestId: string
  workerId: string
  workerName?: string
  /** Contato público do prestador (decisão 9): chega a quem enxerga o orçamento. */
  workerPhone?: string | null
  workerTrade?: ServiceArea
  workerRatingAvg?: number
  workerRatingCount?: number
  /** Empresa do prestador (decisão 8): é o alvo do bloqueio por empresa. */
  workerCompanyId?: string
  workerCompanyName?: string
}

export interface ICreateBudgetInput {
  price: number
  estimatedDays: number
  startDate?: string
  description: string
}

export interface IUpdateBudgetInput {
  price?: number
  estimatedDays?: number
  startDate?: string
  description?: string
}