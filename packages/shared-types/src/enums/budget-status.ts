export const BudgetStatus = {
  SUBMITTED: 'SUBMITTED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const

export type BudgetStatus = (typeof BudgetStatus)[keyof typeof BudgetStatus]