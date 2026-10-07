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
import { assertApprovedMembership, type AccessUser } from '../../common/access/request-access.policy';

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
    await this.assertScope(condominiumId, user);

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

  async create(
    condominiumId: string,
    dto: CreateRestrictionDto,
    user: AccessUser,
  ): Promise<RestrictionResponseDto> {
    await this.assertScope(condominiumId, user);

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
        where: { id: dto.workerId! },
        select: { id: true },
      });
      if (!worker) throw new NotFoundException('Prestador não encontrado');

      const activeMembership = await this.prisma.companyMembership.findFirst({
        where: { userId: dto.workerId! },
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
    await this.assertScope(condominiumId, user);

    const restriction = await this.prisma.condominiumRestriction.findFirst({
      where: { id: restrictionId, condominiumId },
      select: { id: true },
    });
    if (!restriction) {
      throw new NotFoundException(
        'Bloqueio não encontrado neste condomínio',
      );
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

  private async assertScope(
    condominiumId: string,
    user: AccessUser,
  ): Promise<void> {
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