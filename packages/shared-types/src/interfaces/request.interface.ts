import type { RequestStatus } from '../enums/request-status.js'
import type { ServiceArea } from '../enums/service-area.js'

export interface IStatusHistoryEntry {
  id: string
  oldStatus?: RequestStatus
  newStatus: RequestStatus
  changedAt: Date
  comment?: string
}

export interface IRequest {
  id: string
  title: string
  description: string
  area: ServiceArea
  status: RequestStatus
  createdAt: Date
  updatedAt: Date
  requesterId: string
  requesterName: string
  condominiumId: string
  assignedWorkerId?: string | null
  assignedWorkerName?: string
  history?: IStatusHistoryEntry[]
}
