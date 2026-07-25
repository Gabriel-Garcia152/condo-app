import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { RequestStatus, UserRole } from '@condo-app/shared-types';
import type { IAttachment } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageServiceFacade } from '../storage/storage.service';
import { CreateAttachmentDto } from './dto/create-attachment.dto';

@Injectable()
export class AttachmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageServiceFacade,
  ) {}

  async create(
    dto: CreateAttachmentDto,
    file: Express.Multer.File,
    user: { id: string; role: UserRole; condominiumId: string },
  ): Promise<IAttachment> {
    const request = await this.prisma.request.findUnique({
      where: { id: dto.requestId },
    });

    if (!request) {
      throw new NotFoundException('Solicitação não encontrada');
    }

    this.validateAccess(request, user);

    if (!this.isValidImageBuffer(file.buffer)) {
      throw new BadRequestException(
        'Assinatura do arquivo inválida. Apenas imagens válidas (JPEG, PNG, GIF, WEBP) são permitidas.',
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

  async findByRequest(requestId: string): Promise<IAttachment[]> {
    const attachments = await this.prisma.attachment.findMany({
      where: { requestId },
      orderBy: { uploadedAt: 'desc' },
    });

    return attachments.map((a) => this.toResponse(a));
  }

  async remove(
    id: string,
    user: { id: string; role: UserRole; condominiumId: string },
  ): Promise<void> {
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
    user: { id: string; role: UserRole; condominiumId: string },
  ): void {
    if (user.role === UserRole.ADMIN) return;

    if (
      (user.role === UserRole.RESIDENT || user.role === UserRole.SYNDIC) &&
      request.condominiumId !== user.condominiumId
    ) {
      throw new ForbiddenException(
        'Você só pode acessar solicitações do seu condomínio',
      );
    }

    if (
      user.role === UserRole.RESIDENT &&
      (request.requesterId !== user.id || request.status !== RequestStatus.OPEN)
    ) {
      throw new ForbiddenException(
        'Você só pode editar suas próprias solicitações abertas',
      );
    }
  }

  private isValidImageBuffer(buffer: Buffer): boolean {
    if (!buffer || buffer.length < 4) return false;

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return true;
    }

    // PNG: 89 50 4E 47
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return true;
    }

    // GIF: 47 49 46 38 ('GIF8')
    if (
      buffer[0] === 0x47 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x38
    ) {
      return true;
    }

    // WEBP: RIFF (bytes 0-3) and WEBP (bytes 8-11)
    if (buffer.length >= 12) {
      const isRiff =
        buffer[0] === 0x52 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x46;
      const isWebp =
        buffer[8] === 0x57 &&
        buffer[9] === 0x45 &&
        buffer[10] === 0x42 &&
        buffer[11] === 0x50;
      if (isRiff && isWebp) return true;
    }

    return false;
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
