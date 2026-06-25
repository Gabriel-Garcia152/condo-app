export const UserRole = {
  ADMIN: 'ADMIN',
  SYNDIC: 'SYNDIC',
  RESIDENT: 'RESIDENT',
  WORKER: 'WORKER',
} as const

export type UserRole = (typeof UserRole)[keyof typeof UserRole]
