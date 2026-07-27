export const AttachmentType = {
  ISSUE_EVIDENCE: 'ISSUE_EVIDENCE',
  BUDGET_DOC: 'BUDGET_DOC',
  WORK_PROOF: 'WORK_PROOF',
  INVOICE: 'INVOICE',
} as const

export type AttachmentType = (typeof AttachmentType)[keyof typeof AttachmentType]
