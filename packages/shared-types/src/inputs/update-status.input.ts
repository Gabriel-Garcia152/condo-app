import type { RequestStatus } from '../enums/request-status.js'

export interface IUpdateStatusInput {
  status: RequestStatus
  comment?: string
}
