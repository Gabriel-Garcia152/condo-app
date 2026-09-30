import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
  RequestStatus,
  ServiceArea,
} from '@condo-app/shared-types';
import {
  assertApprovedMembership,
  assertCanAccessRequest,
  canWorkerAccessRequest,
  type AccessUser,
} from '../../common/access/request-access.policy';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { FilterRequestDto } from './dto/filter-request.dto';
import { RequestResponseDto } from './dto/request-response.dto';

/**
 * Exportada só para o spec. A divisão do enum re-tipou esta tabela para
 * `Record<EffectiveRole, ...>`, e o compilador garante que as quatro chaves
 * existam — mas não que o *conteúdo* de cada uma não mudou. O teste fixa as
 * âncoras que o código depende.
 */
export const ALLOWED_TRANSITIONS: Record<
  EffectiveRole,
  Record<RequestStatus, RequestStatus[]>
> = {
  [GlobalRole.PLATFORM_ADMIN]: {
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
  [CondominiumRole.SYNDIC]: {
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
  [GlobalRole.WORKER]: {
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
  [CondominiumRole.RESIDENT]: {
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
    user: AccessUser,
  ): Promise<RequestResponseDto> {
    assertApprovedMembership(user);

    if (user.role === CondominiumRole.RESIDENT && !user.condominiumId) {
      throw new ForbiddenException(
        'Aguarde a aprovação do seu cadastro no condomínio',
      );
    }

    if (
      user.role !== GlobalRole.PLATFORM_ADMIN &&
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
    user: AccessUser,
  ): Promise<RequestResponseDto[]> {
    assertApprovedMembership(user);

    const where: Record<string, unknown> = {};

    if (filter.area) where.area = filter.area;
    if (filter.mine) where.requesterId = user.id;

    if (user.role === GlobalRole.WORKER) {
      if (filter.status && !canWorkerAccessRequest(filter.status)) {
        return [];
      }
      where.status = filter.status ?? { not: RequestStatus.OPEN };
    } else if (user.role === GlobalRole.PLATFORM_ADMIN) {
      if (filter.status) where.status = filter.status;
      if (filter.condominiumId) where.condominiumId = filter.condominiumId;
    } else {
      if (filter.status) where.status = filter.status;
      where.condominiumId = user.condominiumId;
    }

    const requests = await this.prisma.request.findMany({
      where,
      include: { requester: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return requests.map((r) => this.toResponse(r));
  }

  async findOne(id: string, user: AccessUser): Promise<RequestResponseDto> {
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
    user: AccessUser,
  ): Promise<RequestResponseDto> {
    const request = await this.prisma.request.findUnique({ where: { id } });

    if (!request) {
      throw new NotFoundException(`Solicitação ${id} não encontrada`);
    }

    this.validateAccess(request, user);

    if (
      user.role !== GlobalRole.PLATFORM_ADMIN &&
      request.requesterId !== user.id
    ) {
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
    user: AccessUser,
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

    const refreshedRequest = await this.prisma.$transaction(async (tx) => {
      const updateResult = await tx.request.updateMany({
        where: { id, updatedAt: previousUpdatedAt },
        data: {
          status: dto.status,
        },
      });

      if (updateResult.count === 0) {
        throw new ConflictException(
          'Solicitação foi modificada por outro usuário. Recarregue e tente novamente.',
        );
      }

      await tx.statusHistory.create({
        data: {
          requestId: id,
          oldStatus: request.status,
          newStatus: dto.status,
          comment: dto.comment,
        },
      });

      return tx.request.findUnique({
        where: { id },
        include: {
          history: { orderBy: { changedAt: 'asc' } },
          requester: { select: { name: true } },
        },
      });
    });

    if (!refreshedRequest) {
      throw new NotFoundException(`Solicitação ${id} não encontrada`);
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

    return this.toResponse(refreshedRequest);
  }

  async remove(id: string, user: AccessUser): Promise<void> {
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
    request: {
      requesterId: string;
      condominiumId: string;
      status: RequestStatus;
    },
    user: AccessUser,
  ): void {
    assertCanAccessRequest(user, request);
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
