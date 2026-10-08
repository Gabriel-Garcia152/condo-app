import {
  Injectable,
  Logger,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  BudgetStatus,
  CondominiumRole,
  GlobalRole,
  RequestStatus,
  ServiceArea,
} from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { BudgetResponseDto } from './dto/budget-response.dto';
import {
  assertApprovedMembership,
  assertCanAccessRequest,
  type AccessUser,
} from '../../common/access/request-access.policy';

/**
 * Cotação (WORKER_FLOW — decisões 1–4, Q1):
 * - primeiro orçamento move `PENDING → BUDGETING`;
 * - worker vê/edita/retira só a própria proposta enquanto `BUDGETING`;
 * - `APPROVED` só existe via aprovação de um orçamento (decisão 4).
 */
@Injectable()
export class BudgetService {
  private readonly logger = new Logger(BudgetService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(
    requestId: string,
    dto: CreateBudgetDto,
    user: AccessUser,
  ): Promise<BudgetResponseDto> {
    assertApprovedMembership(user);

    if (user.role !== GlobalRole.WORKER) {
      throw new ForbiddenException(
        'Somente prestadores podem enviar orçamentos',
      );
    }

    const request = await this.prisma.request.findUnique({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException(`Solicitação ${requestId} não encontrada`);
    }

    // Elegibilidade de cotação: status PENDING/BUDGETING + área do vínculo +
    // sem restrição (regras 1 e 2 da política de acesso).
    await assertCanAccessRequest(this.prisma, user, request);

    const existing = await this.prisma.budget.findFirst({
      where: { requestId, workerId: user.id },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'Você já enviou um orçamento para esta solicitação',
      );
    }

    const budget = await this.prisma.$transaction(async (tx) => {
      const created = await tx.budget.create({
        data: {
          price: dto.price,
          estimatedDays: dto.estimatedDays,
          startDate: dto.startDate
            ? new Date(dto.startDate).toISOString()
            : null,
          description: dto.description,
          requestId,
          workerId: user.id,
        },
        include: this.workerInclude,
      });

      // Decisão 1: o primeiro orçamento abre a cotação.
      if (request.status === RequestStatus.PENDING) {
        await tx.request.update({
          where: { id: requestId },
          data: {
            status: RequestStatus.BUDGETING,
            history: {
              create: {
                oldStatus: RequestStatus.PENDING,
                newStatus: RequestStatus.BUDGETING,
              },
            },
          },
        });
      }

      return created;
    });

    this.logger.log(
      JSON.stringify({
        event: 'BUDGET_CREATED',
        budgetId: budget.id,
        requestId,
        workerId: user.id,
        price: budget.price,
        timestamp: new Date().toISOString(),
      }),
    );

    return this.toResponse(budget);
  }

  async findByRequest(
    requestId: string,
    user: AccessUser,
  ): Promise<BudgetResponseDto[]> {
    const request = await this.prisma.request.findUnique({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException(`Solicitação ${requestId} não encontrada`);
    }

    await assertCanAccessRequest(this.prisma, user, request);

    // Visibilidade (decisão 2, Q1):
    // - worker: apenas a própria proposta;
    // - morador: apenas o orçamento aprovado, após a solicitação sair de
    //   cotação (só `APPROVED` em diante);
    // - síndico/admin: todas.
    const where: {
      requestId: string;
      workerId?: string;
      status?: BudgetStatus;
    } = { requestId };

    if (user.role === GlobalRole.WORKER) {
      where.workerId = user.id;
    } else if (user.role === CondominiumRole.RESIDENT) {
      const visibleFor: RequestStatus[] = [
        RequestStatus.APPROVED,
        RequestStatus.IN_PROGRESS,
        RequestStatus.VALIDATING,
        RequestStatus.ADJUSTING,
        RequestStatus.COMPLETED,
      ];
      if (!visibleFor.includes(request.status)) {
        return [];
      }
      where.status = BudgetStatus.APPROVED;
    }

    const budgets = await this.prisma.budget.findMany({
      where,
      include: this.workerInclude,
      orderBy: { createdAt: 'asc' },
    });

    return budgets.map((b) => this.toResponse(b));
  }

  async update(
    id: string,
    dto: UpdateBudgetDto,
    user: AccessUser,
  ): Promise<BudgetResponseDto> {
    const budget = await this.prisma.budget.findUnique({
      where: { id },
      include: { request: true },
    });

    if (!budget) {
      throw new NotFoundException(`Orçamento ${id} não encontrado`);
    }

    this.assertOwnActiveProposal(budget, user);

    const updated = await this.prisma.budget.update({
      where: { id },
      data: {
        ...(dto.price !== undefined && { price: dto.price }),
        ...(dto.estimatedDays !== undefined && {
          estimatedDays: dto.estimatedDays,
        }),
        ...(dto.startDate !== undefined && {
          startDate: dto.startDate
            ? new Date(dto.startDate).toISOString()
            : null,
        }),
        ...(dto.description !== undefined && { description: dto.description }),
      },
      include: this.workerInclude,
    });

    return this.toResponse(updated);
  }

  async remove(id: string, user: AccessUser): Promise<void> {
    const budget = await this.prisma.budget.findUnique({
      where: { id },
      include: { request: true },
    });

    if (!budget) {
      throw new NotFoundException(`Orçamento ${id} não encontrado`);
    }

    this.assertOwnActiveProposal(budget, user);

    await this.prisma.budget.delete({ where: { id } });
  }

  /**
   * Aprova uma proposta (decisão 4): a escolhida vira `APPROVED`, as demais
   * `REJECTED`, o prestador escolhido é atribuído e a solicitação sobe para
   * `APPROVED` — tudo na mesma transação.
   */
  async approve(
    requestId: string,
    budgetId: string,
    user: AccessUser,
  ): Promise<void> {
    const request = await this.prisma.request.findUnique({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException(`Solicitação ${requestId} não encontrada`);
    }
    await assertCanAccessRequest(this.prisma, user, request);

    if (request.status !== RequestStatus.BUDGETING) {
      throw new BadRequestException(
        'Só é possível aprovar orçamento com a cotação aberta (BUDGETING)',
      );
    }

    const budget = await this.prisma.budget.findUnique({
      where: { id: budgetId },
    });
    if (!budget || budget.requestId !== requestId) {
      throw new NotFoundException(
        `Orçamento ${budgetId} não encontrado nesta solicitação`,
      );
    }
    if (budget.status !== BudgetStatus.SUBMITTED) {
      throw new ConflictException(
        'Este orçamento já foi decidido — recarregue a cotação',
      );
    }

    await this.prisma.$transaction([
      this.prisma.budget.updateMany({
        where: { requestId, NOT: { id: budgetId } },
        data: { status: BudgetStatus.REJECTED },
      }),
      this.prisma.budget.update({
        where: { id: budgetId },
        data: { status: BudgetStatus.APPROVED },
      }),
      this.prisma.request.update({
        where: { id: requestId },
        data: {
          status: RequestStatus.APPROVED,
          assignedWorkerId: budget.workerId,
          history: {
            create: {
              oldStatus: RequestStatus.BUDGETING,
              newStatus: RequestStatus.APPROVED,
              comment: 'Orçamento aprovado',
            },
          },
        },
      }),
    ]);

    this.logger.log(
      JSON.stringify({
        event: 'BUDGET_APPROVED',
        requestId,
        budgetId: budget.id,
        workerId: budget.workerId,
        decidedBy: user.id,
        timestamp: new Date().toISOString(),
      }),
    );
  }

  private readonly workerInclude = {
    worker: {
      select: {
        id: true,
        name: true,
        phone: true,
        companyMemberships: {
          select: {
            trade: true,
            ratingAvg: true,
            ratingCount: true,
            company: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    },
  } as const;

  /**
   * Só o dono edita/retira a própria proposta, e só enquanto a cotação segue
   * aberta (decisão 2).
   */
  private assertOwnActiveProposal(
    budget: {
      workerId: string;
      status: BudgetStatus;
      request: { id: string; status: RequestStatus };
    },
    user: AccessUser,
  ): void {
    if (user.role !== GlobalRole.WORKER || budget.workerId !== user.id) {
      throw new ForbiddenException(
        'Somente o prestador autor da proposta pode alterá-la',
      );
    }
    if (budget.status !== BudgetStatus.SUBMITTED) {
      throw new ConflictException(
        'A proposta já foi decidida — não é possível alterá-la',
      );
    }
    if (budget.request.status !== RequestStatus.BUDGETING) {
      throw new ConflictException(
        'A cotação não está mais aberta para alterações',
      );
    }
  }

  private toResponse(budget: {
    id: string;
    price: { toString(): string };
    estimatedDays: number;
    startDate: Date | null;
    description: string;
    status: string;
    createdAt: Date;
    requestId: string;
    workerId: string;
    worker?: {
      id: string;
      name: string;
      phone: string | null;
      companyMemberships?: Array<{
        trade: ServiceArea;
        ratingAvg: { toString(): string } | null;
        ratingCount: number;
        company?: { id: string; name: string } | null;
      }>;
    } | null;
  }): BudgetResponseDto {
    const membership = budget.worker?.companyMemberships?.[0];
    return {
      id: budget.id,
      price: Number(budget.price),
      estimatedDays: budget.estimatedDays,
      startDate: budget.startDate?.toISOString() ?? null,
      description: budget.description,
      status: budget.status as BudgetStatus,
      createdAt: budget.createdAt,
      requestId: budget.requestId,
      workerId: budget.workerId,
      workerName: budget.worker?.name,
      workerPhone: budget.worker?.phone ?? null,
      workerTrade: membership?.trade,
      workerRatingAvg:
        membership?.ratingAvg != null
          ? Number(membership.ratingAvg)
          : undefined,
      workerRatingCount: membership?.ratingCount,
      workerCompanyId: membership?.company?.id,
      workerCompanyName: membership?.company?.name,
    };
  }
}
