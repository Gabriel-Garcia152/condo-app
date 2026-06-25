import type { ServiceArea } from '../enums/service-area.js'

export interface ICreateRequestInput {
  title: string
  description: string
  area: ServiceArea
  condominiumId: string
}
