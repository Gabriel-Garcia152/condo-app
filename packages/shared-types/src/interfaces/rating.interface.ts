import type { CondominiumRole } from '../enums/condominium-role.js'

export interface IRating {
  id: string
  score: number
  comment?: string | null
  createdAt: Date
  requestId: string
  workerId: string
  workerName?: string
  authorId: string
  authorRole: CondominiumRole
}

export interface ICreateRatingInput {
  requestId: string
  score: number
  comment?: string
}