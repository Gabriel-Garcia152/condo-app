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

    this.validateAccess(request, user);

    if (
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

    assertCanAccessRequest(user, request);

    const attachments = await this.prisma.attachment.findMany({
      where: { requestId },
      orderBy: { uploadedAt: 'desc' },
    });

    return attachments.map((a) => this.toResponse(a));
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

    this.validateAccess(attachment.request, user);

    await this.storage.delete(attachment.storageKey);

    await this.prisma.attachment.delete({ where: { id } });
  }

  private validateAccess(
    request: {
      requesterId: string;
      condominiumId: string;
      status: RequestStatus;
    },
    user: AccessUser,
  ): void {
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
      url: attachment.url,
      type: attachment.type as IAttachment['type'],
      originalName: attachment.originalName,
      mimeType: attachment.mimeType,
      size: attachment.size,
      uploadedAt: attachment.uploadedAt,
      requestId: attachment.requestId,
    };
  }
}
