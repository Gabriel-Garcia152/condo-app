import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import {
  AttachmentType,
  CondominiumRole,
  GlobalRole,
  RequestStatus,
} from '@condo-app/shared-types';
import type { IAttachment } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageServiceFacade } from '../storage/storage.service';
import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { isAllowedImage } from '../../common/utils/file-type.util';
import {
  assertApprovedMembership,
  assertCanAccessRequest,
  WORKER_QUOTING_STATUSES,
  type AccessUser,
} from '../../common/access/request-access.policy';

@Injectable()
export class AttachmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageServiceFacade,
  ) {}

  async create(
    dto: CreateAttachmentDto,
    file: Express.Multer.File,
    user: AccessUser,
  ): Promise<IAttachment> {
    assertApprovedMembership(user);

    const request = await this.prisma.request.findUnique({
      where: { id: dto.requestId },
    });

    if (!request) {
      throw new NotFoundException('Solicitação não encontrada');
    }

    await this.validateAccess(request, user);

    if (user.role === GlobalRole.WORKER) {
      // Tipos por situação (WORKER_FLOW — política de anexos):
      // - BUDGET_DOC quando pode cotar (status de cotação na própria área);
      // - WORK_PROOF/INVOICE quando é o prestador executante;
      // - ISSUE_EVIDENCE é sempre do morador.
      const canQuote =
        WORKER_QUOTING_STATUSES.includes(request.status) &&
        request.area === user.trade;
      const isAssignee = request.assignedWorkerId === user.id;

      if (dto.type === AttachmentType.ISSUE_EVIDENCE) {
        throw new ForbiddenException(
          'Prestador não pode anexar evidência de ocorrência',
        );
      }
      if (dto.type === AttachmentType.BUDGET_DOC && !canQuote) {
        throw new ForbiddenException(
          'Só é possível anexar o documento do orçamento em solicitações em cotação',
        );
      }
      if (
        (dto.type === AttachmentType.WORK_PROOF ||
          dto.type === AttachmentType.INVOICE) &&
        !isAssignee
      ) {
        throw new ForbiddenException(
          'Registro de execução só para o prestador responsável',
        );
      }
    } else if (
      user.role === CondominiumRole.RESIDENT &&
      dto.type !== AttachmentType.ISSUE_EVIDENCE
    ) {
      throw new ForbiddenException(
        'Residentes só podem anexar imagens de evidência',
      );
    }

    if (!isAllowedImage(file.buffer)) {
      throw new BadRequestException(
        'Tipo de arquivo não suportado — envie JPEG, PNG, GIF ou WebP',
      );
    }

    const result = await this.storage.upload({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      folder: 'requests',
    });

    const attachment = await this.prisma.attachment.create({
      data: {
        url: result.url,
        type: dto.type,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        storageKey: result.key,
        requestId: dto.requestId,
      },
    });

    return this.toResponse(attachment);
  }

  async findByRequest(
    requestId: string,
    user: AccessUser,
  ): Promise<IAttachment[]> {
    const request = await this.prisma.request.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      throw new NotFoundException('Solicitação não encontrada');
    }

    await assertCanAccessRequest(this.prisma, user, request);

    const attachments = await this.prisma.attachment.findMany({
      where: { requestId },
      orderBy: { uploadedAt: 'desc' },
    });

    return attachments.map((a) => this.toResponse(a));
  }

  async getContentUrl(id: string, user: AccessUser): Promise<string> {
    const attachment = await this.prisma.attachment.findUnique({
      where: { id },
      include: { request: true },
    });
    if (!attachment) {
      throw new NotFoundException('Anexo não encontrado');
    }

    await assertCanAccessRequest(this.prisma, user, attachment.request);
    return this.storage.getSignedUrl(attachment.storageKey);
  }

  async remove(id: string, user: AccessUser): Promise<void> {
    assertApprovedMembership(user);

    const attachment = await this.prisma.attachment.findUnique({
      where: { id },
      include: { request: true },
    });

    if (!attachment) {
      throw new NotFoundException('Anexo não encontrado');
    }

    await this.validateAccess(attachment.request, user);

    await this.storage.delete(attachment.storageKey);

    await this.prisma.attachment.delete({ where: { id } });
  }

  private async validateAccess(
    request: {
      requesterId: string;
      condominiumId: string;
      status: RequestStatus;
      area: import('@condo-app/shared-types').ServiceArea;
      assignedWorkerId: string | null;
    },
    user: AccessUser,
  ): Promise<void> {
    // O prestador segue a política compartilhada (trade/atribuição/restrição).
    if (user.role === GlobalRole.WORKER) {
      await assertCanAccessRequest(this.prisma, user, request);
      return;
    }

    if (user.role === GlobalRole.PLATFORM_ADMIN) return;

    if (
      (user.role === CondominiumRole.RESIDENT ||
        user.role === CondominiumRole.SYNDIC) &&
      request.condominiumId !== user.condominiumId
    ) {
      throw new ForbiddenException(
        'Você só pode acessar solicitações do seu condomínio',
      );
    }

    if (
      user.role === CondominiumRole.RESIDENT &&
      (request.requesterId !== user.id || request.status !== RequestStatus.OPEN)
    ) {
      throw new ForbiddenException(
        'Você só pode editar suas próprias solicitações abertas',
      );
    }
  }

  private toResponse(attachment: {
    id: string;
    url: string;
    type: string;
    originalName: string;
    mimeType: string;
    size: number;
    uploadedAt: Date;
    requestId: string;
  }): IAttachment {
    return {
      id: attachment.id,
      // A URL de conteúdo passa por autorização da solicitação antes de gerar
      // um link temporário para o storage privado.
      url: `/api/attachments/${attachment.id}/content`,
      type: attachment.type as IAttachment['type'],
      originalName: attachment.originalName,
      mimeType: attachment.mimeType,
      size: attachment.size,
      uploadedAt: attachment.uploadedAt,
      requestId: attachment.requestId,
    };
  }
}
