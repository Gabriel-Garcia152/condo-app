export const RequestStatus = {
  OPEN: 'OPEN',
  PENDING: 'PENDING',
  BUDGETING: 'BUDGETING',
  APPROVED: 'APPROVED',
  IN_PROGRESS: 'IN_PROGRESS',
  VALIDATING: 'VALIDATING',
  ADJUSTING: 'ADJUSTING',
  COMPLETED: 'COMPLETED',
  CANCELED: 'CANCELED',
} as const

export type RequestStatus = (typeof RequestStatus)[keyof typeof RequestStatus]
