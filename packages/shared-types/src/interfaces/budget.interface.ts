import type { BudgetStatus } from '../enums/budget-status.js'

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