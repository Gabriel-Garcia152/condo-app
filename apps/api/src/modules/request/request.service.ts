import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { RequestStatus, UserRole, ServiceArea } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { FilterRequestDto } from './dto/filter-request.dto';
import { RequestResponseDto } from './dto/request-response.dto';

const ALLOWED_TRANSITIONS: Record<
  UserRole,
  Record<RequestStatus, RequestStatus[]>
> = {
  [UserRole.ADMIN]: {
    [RequestStatus.OPEN]: [RequestStatus.PENDING, RequestStatus.CANCELED],
    [RequestStatus.PENDING]: [RequestStatus.BUDGETING, RequestStatus.CANCELED],
    [RequestStatus.BUDGETING]: [RequestStatus.APPROVED, RequestStatus.OPEN],
    [RequestStatus.APPROVED]: [
      RequestStatus.IN_PROGRESS,
      RequestStatus.CANCELED,
    ],
    [RequestStatus.IN_PROGRESS]: [RequestStatus.VALIDATING],
    [RequestStatus.VALIDATING]: [
      RequestStatus.COMPLETED,
      RequestStatus.ADJUSTING,
    ],
    [RequestStatus.ADJUSTING]: [RequestStatus.BUDGETING],
    [RequestStatus.COMPLETED]: [],
    [RequestStatus.CANCELED]: [],
  },
  [UserRole.SYNDIC]: {
    [RequestStatus.OPEN]: [
      RequestStatus.PENDING,
      RequestStatus.COMPLETED,
      RequestStatus.CANCELED,
    ],
    [RequestStatus.PENDING]: [RequestStatus.COMPLETED],
    [RequestStatus.BUDGETING]: [
      RequestStatus.APPROVED,
      RequestStatus.COMPLETED,
      RequestStatus.OPEN,
    ],
    [RequestStatus.APPROVED]: [RequestStatus.COMPLETED],
    [RequestStatus.IN_PROGRESS]: [RequestStatus.COMPLETED],
    [RequestStatus.VALIDATING]: [
      RequestStatus.COMPLETED,
      RequestStatus.ADJUSTING,
    ],
    [RequestStatus.ADJUSTING]: [
      RequestStatus.BUDGETING,
      RequestStatus.COMPLETED,
    ],
    [RequestStatus.COMPLETED]: [],
    [RequestStatus.CANCELED]: [],
  },
  [UserRole.WORKER]: {
    [RequestStatus.APPROVED]: [RequestStatus.IN_PROGRESS],
    [RequestStatus.IN_PROGRESS]: [RequestStatus.VALIDATING],
    [RequestStatus.OPEN]: [],
    [RequestStatus.PENDING]: [],
    [RequestStatus.BUDGETING]: [],
    [RequestStatus.VALIDATING]: [],
    [RequestStatus.ADJUSTING]: [],
    [RequestStatus.COMPLETED]: [],
    [RequestStatus.CANCELED]: [],
  },
  [UserRole.RESIDENT]: {
    [RequestStatus.OPEN]: [],
    [RequestStatus.PENDING]: [],
    [RequestStatus.BUDGETING]: [],
    [RequestStatus.APPROVED]: [],
    [RequestStatus.IN_PROGRESS]: [],
    [RequestStatus.VALIDATING]: [],
    [RequestStatus.ADJUSTING]: [],
    [RequestStatus.COMPLETED]: [],
    [RequestStatus.CANCELED]: [],
  },
};

@Injectable()
export class RequestService {
  private readonly logger = new Logger(RequestService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(
    dto: CreateRequestDto,
    user: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<RequestResponseDto> {
    if (user.role === UserRole.RESIDENT && !user.condominiumId) {
      throw new ForbiddenException(
        'Aguarde a aprovação do seu cadastro no condomínio',
      );
    }

    if (
      user.role !== UserRole.ADMIN &&
      dto.condominiumId !== user.condominiumId
    ) {
      throw new ForbiddenException(
        'Você só pode criar solicitações no seu próprio condomínio',
      );
    }

    const request = await this.prisma.request.create({
      data: {
        title: dto.title,
        description: dto.description,
        area: dto.area,
        status: RequestStatus.OPEN,
        requesterId: user.id,
        condominiumId: dto.condominiumId,
        history: {
          create: {
            newStatus: RequestStatus.OPEN,
          },
        },
      },
      include: { requester: { select: { name: true } } },
    });

    this.logger.log(
      JSON.stringify({
        event: 'REQUEST_CREATED',
        requestId: request.id,
        userId: user.id,
        userRole: user.role,
        condominiumId: user.condominiumId,
        area: dto.area,
        timestamp: new Date().toISOString(),
      }),
    );

    return this.toResponse(request);
  }

  async findAll(
    filter: FilterRequestDto,
    user: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<RequestResponseDto[]> {
    const where: Record<string, unknown> = {};

    if (filter.status) where.status = filter.status;
    if (filter.area) where.area = filter.area;
    if (filter.mine) where.requesterId = user.id;

    if (user.role === UserRole.RESIDENT || user.role === UserRole.SYNDIC) {
      where.condominiumId = user.condominiumId;
    } else if (user.role === UserRole.ADMIN && filter.condominiumId) {
      where.condominiumId = user.condominiumId;
    }

    const requests = await this.prisma.request.findMany({
      where,
      include: { requester: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return requests.map((r) => this.toResponse(r));
  }

  async findOne(
    id: string,
    user: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<RequestResponseDto> {
    const request = await this.prisma.request.findUnique({
      where: { id },
      include: {
        history: { orderBy: { changedAt: 'asc' } },
        requester: { select: { name: true } },
      },
    });

    if (!request) {
      throw new NotFoundException(`Solicitação ${id} não encontrada`);
    }

    this.validateAccess(request, user);

    return this.toResponse(request);
  }

  async update(
    id: string,
    dto: UpdateRequestDto,
    user: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<RequestResponseDto> {
    const request = await this.prisma.request.findUnique({ where: { id } });

    if (!request) {
      throw new NotFoundException(`Solicitação ${id} não encontrada`);
    }

    this.validateAccess(request, user);

    if (user.role !== UserRole.ADMIN && request.requesterId !== user.id) {
      throw new ForbiddenException(
        'Você só pode editar suas próprias solicitações',
      );
    }

    const updated = await this.prisma.request.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && { description: dto.description }),
      },
      include: { requester: { select: { name: true } } },
    });

    return this.toResponse(updated);
  }

  async updateStatus(
    id: string,
    dto: UpdateStatusDto,
    user: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<RequestResponseDto> {
    const request = await this.prisma.request.findUnique({ where: { id } });

    if (!request) {
      throw new NotFoundException(`Solicitação ${id} não encontrada`);
    }

    this.validateAccess(request, user);

    const allowed = ALLOWED_TRANSITIONS[user.role]?.[request.status];

    if (!allowed?.includes(dto.status)) {
      throw new ForbiddenException(
        `Transição de ${request.status} para ${dto.status} não permitida para seu perfil`,
      );
    }

    const previousUpdatedAt = request.updatedAt;

    const [updateResult, , refreshedRequest] = await this.prisma.$transaction([
      this.prisma.request.updateMany({
        where: { id, updatedAt: previousUpdatedAt },
        data: {
          status: dto.status,
        },
      }),
      this.prisma.statusHistory.create({
        data: {
          requestId: id,
          oldStatus: request.status,
          newStatus: dto.status,
          comment: dto.comment,
        },
      }),
      this.prisma.request.findUnique({
        where: { id },
        include: {
          history: { orderBy: { changedAt: 'asc' } },
          requester: { select: { name: true } },
        },
      }),
    ]);

    if (updateResult.count === 0) {
      throw new ConflictException(
        'Solicitação foi modificada por outro usuário. Recarregue e tente novamente.',
      );
    }

    this.logger.log(
      JSON.stringify({
        event: 'STATUS_CHANGE',
        requestId: id,
        userId: user.id,
        userRole: user.role,
        condominiumId: user.condominiumId,
        from: request.status,
        to: dto.status,
        comment: dto.comment,
        timestamp: new Date().toISOString(),
      }),
    );

    return this.toResponse(refreshedRequest!);
  }

  async remove(
    id: string,
    user: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<void> {
    const request = await this.prisma.request.findUnique({ where: { id } });

    if (!request) {
      throw new NotFoundException(`Solicitação ${id} não encontrada`);
    }

    this.validateAccess(request, user);

    await this.prisma.$transaction([
      this.prisma.statusHistory.deleteMany({ where: { requestId: id } }),
      this.prisma.budget.deleteMany({ where: { requestId: id } }),
      this.prisma.attachment.deleteMany({ where: { requestId: id } }),
      this.prisma.rating.deleteMany({ where: { requestId: id } }),
      this.prisma.request.delete({ where: { id } }),
    ]);
  }

  private validateAccess(
    request: { requesterId: string; condominiumId: string },
    user: { id: string; role: UserRole; condominiumId: string | null },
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

    if (user.role === UserRole.WORKER) return;
  }

  private toResponse(request: {
    id: string;
    title: string;
    description: string;
    area: string;
    status: string;
    createdAt: Date;
    updatedAt: Date;
    requesterId: string;
    condominiumId: string;
    requester?: { name: string } | null;
    history?: Array<{
      id: string;
      oldStatus: string | null;
      newStatus: string;
      changedAt: Date;
      comment: string | null;
    }>;
  }): RequestResponseDto {
    return {
      id: request.id,
      title: request.title,
      description: request.description,
      area: request.area as ServiceArea,
      status: request.status as RequestStatus,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
      requesterId: request.requesterId,
      requesterName: request.requester?.name ?? 'Desconhecido',
      condominiumId: request.condominiumId,
      history: request.history?.map((h) => ({
        id: h.id,
        oldStatus: h.oldStatus as RequestStatus | undefined,
        newStatus: h.newStatus as RequestStatus,
        changedAt: h.changedAt,
        comment: h.comment ?? undefined,
      })),
    };
  }
}
