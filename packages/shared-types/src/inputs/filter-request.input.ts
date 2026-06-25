import type { RequestStatus } from '../enums/request-status.js'

export interface IFilterRequestInput {
  status?: RequestStatus
  condominiumId?: string
}
