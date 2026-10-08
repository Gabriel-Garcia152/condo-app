import {
  Injectable,
  Logger,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { CondominiumRole, GlobalRole } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRestrictionDto } from './dto/create-restriction.dto';
import { RestrictionResponseDto } from './dto/restriction-response.dto';
import { RestrictionTargetsDto } from './dto/restriction-targets-response.dto';
import {
  assertApprovedMembership,
  type AccessUser,
} from '../../common/access/request-access.policy';

/**
 * Gestão de bloqueios (WORKER_FLOW — decisão 8):
 * - alvo é `workerId` XOR `companyId`; bloquear a empresa cascalha para os
 *   prestadores dela na política de acesso (`isWorkerBlocked`);
 * - apenas síndico do condomínio ou plataforma.
 */
@Injectable()
export class RestrictionService {
  private readonly logger = new Logger(RestrictionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findByCondominium(
    condominiumId: string,
    user: AccessUser,
  ): Promise<RestrictionResponseDto[]> {
    this.assertScope(condominiumId, user);

    const restrictions = await this.prisma.condominiumRestriction.findMany({
      where: { condominiumId },
      include: {
        company: { select: { name: true } },
        worker: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return restrictions.map((r) => ({
      id: r.id,
      condominiumId: r.condominiumId,
      companyId: r.companyId,
      workerId: r.workerId,
      companyName: r.company?.name,
      workerName: r.worker?.name,
      reason: r.reason,
      createdAt: r.createdAt,
    }));
  }

  /**
   * Alvos disponíveis para bloqueio na tela dedicada do síndico: prestadores
   * que já propuseram orçamento em solicitações deste condomínio e as empresas
   * desses prestadores. Escopo idêntico ao do painel de orçamentos (decisão 8).
   */
  async findTargets(
    condominiumId: string,
    user: AccessUser,
  ): Promise<RestrictionTargetsDto> {
    this.assertScope(condominiumId, user);

    const workers = await this.prisma.user.findMany({
      where: {
        platformRole: GlobalRole.WORKER,
        budgets: { some: { request: { condominiumId } } },
      },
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
      orderBy: { name: 'asc' },
    });

    const companies = await this.prisma.company.findMany({
      where: {
        memberships: {
          some: { user: { budgets: { some: { request: { condominiumId } } } } },
        },
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });

    return {
      workers: workers.map((w) => {
        const membership = w.companyMemberships[0];
        return {
          id: w.id,
          name: w.name,
          phone: w.phone,
          trade: membership?.trade,
          ratingAvg:
            membership?.ratingAvg != null ? Number(membership.ratingAvg) : null,
          ratingCount: membership?.ratingCount ?? 0,
          companyId: membership?.company?.id ?? null,
          companyName: membership?.company?.name,
        };
      }),
      companies,
    };
  }

  async create(
    condominiumId: string,
    dto: CreateRestrictionDto,
    user: AccessUser,
  ): Promise<RestrictionResponseDto> {
    this.assertScope(condominiumId, user);

    const hasCompany = Boolean(dto.companyId);
    const hasWorker = Boolean(dto.workerId);
    if (hasCompany === hasWorker) {
      throw new BadRequestException(
        'Informe um prestador OU uma empresa para o bloqueio (nunca ambos, nunca nenhum)',
      );
    }

    if (dto.companyId) {
      const company = await this.prisma.company.findUnique({
        where: { id: dto.companyId },
        select: { id: true },
      });
      if (!company) throw new NotFoundException('Empresa não encontrada');
    } else if (dto.workerId) {
      const worker = await this.prisma.user.findUnique({
        where: { id: dto.workerId },
        select: { id: true },
      });
      if (!worker) throw new NotFoundException('Prestador não encontrado');

      const activeMembership = await this.prisma.companyMembership.findFirst({
        where: { userId: dto.workerId },
        select: { id: true },
      });
      if (!activeMembership) {
        throw new BadRequestException(
          'Prestador sem vínculo ativo — impossível bloquear para serviços',
        );
      }
    }

    const existing = await this.prisma.condominiumRestriction.findFirst({
      where: {
        condominiumId,
        ...(dto.companyId ? { companyId: dto.companyId } : {}),
        ...(dto.workerId ? { workerId: dto.workerId } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'Já existe um bloqueio ativo para este alvo no condomínio',
      );
    }

    const restriction = await this.prisma.condominiumRestriction.create({
      data: {
        condominiumId,
        companyId: dto.companyId ?? null,
        workerId: dto.workerId ?? null,
        reason: dto.reason ?? null,
        addedById: user.id,
      },
      include: {
        company: { select: { name: true } },
        worker: { select: { name: true } },
      },
    });

    this.logger.log(
      JSON.stringify({
        event: 'RESTRICTION_CREATED',
        condominiumId,
        workerId: restriction.workerId,
        companyId: restriction.companyId,
        addedBy: user.id,
        timestamp: new Date().toISOString(),
      }),
    );

    return {
      id: restriction.id,
      condominiumId: restriction.condominiumId,
      companyId: restriction.companyId,
      workerId: restriction.workerId,
      companyName: restriction.company?.name,
      workerName: restriction.worker?.name,
      reason: restriction.reason,
      createdAt: restriction.createdAt,
    };
  }

  async remove(
    condominiumId: string,
    restrictionId: string,
    user: AccessUser,
  ): Promise<void> {
    this.assertScope(condominiumId, user);

    const restriction = await this.prisma.condominiumRestriction.findFirst({
      where: { id: restrictionId, condominiumId },
      select: { id: true },
    });
    if (!restriction) {
      throw new NotFoundException('Bloqueio não encontrado neste condomínio');
    }

    await this.prisma.condominiumRestriction.delete({
      where: { id: restrictionId },
    });

    this.logger.log(
      JSON.stringify({
        event: 'RESTRICTION_REMOVED',
        condominiumId,
        restrictionId,
        removedBy: user.id,
        timestamp: new Date().toISOString(),
      }),
    );
  }

  private assertScope(condominiumId: string, user: AccessUser): void {
    assertApprovedMembership(user);

    if (user.role === GlobalRole.PLATFORM_ADMIN) return;

    if (
      user.role !== CondominiumRole.SYNDIC ||
      user.condominiumId !== condominiumId
    ) {
      throw new ForbiddenException(
        'Somente o síndico deste condomínio pode gerenciar bloqueios',
      );
    }
  }
}
