import type { AttachmentType } from '../enums/attachment-type.js'

export interface IAttachment {
  id: string
  url: string
  type: AttachmentType
  originalName: string
  mimeType: string
  size: number
  uploadedAt: Date
  requestId: string
}
