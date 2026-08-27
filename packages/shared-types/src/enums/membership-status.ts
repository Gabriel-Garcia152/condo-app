export const MembershipStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const

export type MembershipStatus = (typeof MembershipStatus)[keyof typeof MembershipStatus]
