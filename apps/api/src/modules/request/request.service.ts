import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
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
  WORKER_ASSIGNED_STATUSES,
  WORKER_QUOTING_STATUSES,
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
    [RequestStatus.BUDGETING]: [RequestStatus.CANCELED],
    [RequestStatus.APPROVED]: [
      RequestStatus.IN_PROGRESS,
      RequestStatus.CANCELED,
    ],
    [RequestStatus.IN_PROGRESS]: [
      RequestStatus.VALIDATING,
      RequestStatus.CANCELED,
    ],
    [RequestStatus.VALIDATING]: [
      RequestStatus.COMPLETED,
      RequestStatus.ADJUSTING,
      RequestStatus.CANCELED,
    ],
    [RequestStatus.ADJUSTING]: [
      RequestStatus.BUDGETING,
      RequestStatus.IN_PROGRESS,
      RequestStatus.CANCELED,
    ],
    [RequestStatus.COMPLETED]: [RequestStatus.CANCELED],
    [RequestStatus.CANCELED]: [],
  },
  [CondominiumRole.SYNDIC]: {
    [RequestStatus.OPEN]: [RequestStatus.PENDING, RequestStatus.CANCELED],
    [RequestStatus.PENDING]: [RequestStatus.CANCELED],
    [RequestStatus.BUDGETING]: [RequestStatus.CANCELED],
    [RequestStatus.APPROVED]: [RequestStatus.CANCELED],
    [RequestStatus.IN_PROGRESS]: [RequestStatus.CANCELED],
    [RequestStatus.VALIDATING]: [
      RequestStatus.COMPLETED,
      RequestStatus.ADJUSTING,
      RequestStatus.CANCELED,
    ],
    [RequestStatus.ADJUSTING]: [
      RequestStatus.BUDGETING,
      RequestStatus.CANCELED,
    ],
    [RequestStatus.COMPLETED]: [RequestStatus.CANCELED],
    [RequestStatus.CANCELED]: [],
  },
  [GlobalRole.WORKER]: {
    [RequestStatus.APPROVED]: [RequestStatus.IN_PROGRESS],
    [RequestStatus.IN_PROGRESS]: [RequestStatus.VALIDATING],
    [RequestStatus.ADJUSTING]: [RequestStatus.IN_PROGRESS],
    [RequestStatus.OPEN]: [],
    [RequestStatus.PENDING]: [],
    [RequestStatus.BUDGETING]: [],
    [RequestStatus.VALIDATING]: [],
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

    const where: Prisma.RequestWhereInput = {};

    if (filter.mine) where.requesterId = user.id;

    if (user.role === GlobalRole.WORKER) {
      // Central de cotação: prestador sem vínculo não vê nada.
      if (!user.trade) return [];

      const restrictions = await this.prisma.condominiumRestriction.findMany({
        where: {
          OR: [
            { workerId: user.id },
            ...(user.companyId ? [{ companyId: user.companyId }] : []),
          ],
        },
        select: { condominiumId: true },
      });
      const blocked = restrictions.map((r) => r.condominiumId);
      if (blocked.length) where.condominiumId = { notIn: blocked };

      const quotingStatuses = filter.status
        ? WORKER_QUOTING_STATUSES.filter((s) => s === filter.status)
        : [...WORKER_QUOTING_STATUSES];
      const assignedStatuses = filter.status
        ? WORKER_ASSIGNED_STATUSES.filter((s) => s === filter.status)
        : [...WORKER_ASSIGNED_STATUSES];
      if (filter.area && filter.area !== user.trade) {
        return [];
      }
      if (!quotingStatuses.length && !assignedStatuses.length) return [];

      // Fila de cotação (pela área do vínculo) + execução/histórico
      // (pela atribuição) — regras 2 e 3 da política de acesso.
      where.OR = [
        { area: user.trade, status: { in: quotingStatuses } },
        { assignedWorkerId: user.id, status: { in: assignedStatuses } },
      ];
    } else {
      if (filter.area) where.area = filter.area;
      if (filter.status) where.status = filter.status;
      if (user.role === GlobalRole.PLATFORM_ADMIN) {
        if (filter.condominiumId) where.condominiumId = filter.condominiumId;
      } else {
        where.condominiumId = user.condominiumId ?? undefined;
      }
    }

    const requests = await this.prisma.request.findMany({
      where,
      include: {
        requester: { select: { name: true } },
        assignedWorker: { select: { name: true } },
      },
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
        assignedWorker: { select: { name: true } },
      },
    });

    if (!request) {
      throw new NotFoundException(`Solicitação ${id} não encontrada`);
    }

    await this.validateAccess(request, user);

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

    await this.validateAccess(request, user);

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
      include: {
        requester: { select: { name: true } },
        assignedWorker: { select: { name: true } },
      },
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

    await this.validateAccess(request, user);

    // Worker só executa a própria atribuição (proteção além da política de
    // acesso: a transição de status não pode acontecer em serviço alheio).
    if (
      user.role === GlobalRole.WORKER &&
      request.assignedWorkerId !== user.id
    ) {
      throw new ForbiddenException(
        'Somente o prestador responsável pode executar esta solicitação',
      );
    }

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
          assignedWorker: { select: { name: true } },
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

    await this.validateAccess(request, user);

    await this.prisma.$transaction([
      this.prisma.statusHistory.deleteMany({ where: { requestId: id } }),
      this.prisma.budget.deleteMany({ where: { requestId: id } }),
      this.prisma.attachment.deleteMany({ where: { requestId: id } }),
      this.prisma.rating.deleteMany({ where: { requestId: id } }),
      this.prisma.request.delete({ where: { id } }),
    ]);
  }

  private async validateAccess(
    request: {
      requesterId: string;
      condominiumId: string;
      status: RequestStatus;
      area: ServiceArea;
      assignedWorkerId: string | null;
    },
    user: AccessUser,
  ): Promise<void> {
    await assertCanAccessRequest(this.prisma, user, request);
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
    assignedWorkerId?: string | null;
    requester?: { name: string } | null;
    assignedWorker?: { name: string } | null;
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
      assignedWorkerId: request.assignedWorkerId ?? undefined,
      assignedWorkerName: request.assignedWorker?.name,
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
