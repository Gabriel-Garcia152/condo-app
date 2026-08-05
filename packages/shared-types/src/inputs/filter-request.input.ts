import type { RequestStatus } from '../enums/request-status.js'
import type { ServiceArea } from '../enums/service-area.js'

export interface IFilterRequestInput {
  status?: RequestStatus
  condominiumId?: string
  area?: ServiceArea
  mine?: boolean
}
