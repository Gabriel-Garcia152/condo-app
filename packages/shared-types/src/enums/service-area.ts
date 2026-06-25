export const ServiceArea = {
  HYDRAULIC: 'HYDRAULIC',
  ELECTRICAL: 'ELECTRICAL',
  CONSTRUCTION: 'CONSTRUCTION',
} as const

export type ServiceArea = (typeof ServiceArea)[keyof typeof ServiceArea]
