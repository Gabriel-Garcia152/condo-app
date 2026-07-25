import type { AttachmentType } from '../enums/attachment-type.js'

export interface ICreateAttachmentInput {
  type: AttachmentType
  requestId: string
}
