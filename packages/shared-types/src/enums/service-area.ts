export const ServiceArea = {
  HYDRAULIC: 'HYDRAULIC',
  ELECTRICAL: 'ELECTRICAL',
  MASONRY: 'MASONRY',
  GARDENING: 'GARDENING',
  PAINTING: 'PAINTING',
  CLEANING: 'CLEANING',
  CARPENTRY: 'CARPENTRY',
} as const

export type ServiceArea = (typeof ServiceArea)[keyof typeof ServiceArea]

export const SERVICE_AREA_LABELS: Record<ServiceArea, string> = {
  HYDRAULIC: 'Hidráulica',
  ELECTRICAL: 'Elétrica',
  MASONRY: 'Alvenaria',
  GARDENING: 'Jardinagem',
  PAINTING: 'Pintura',
  CLEANING: 'Limpeza',
  CARPENTRY: 'Marcenaria',
}