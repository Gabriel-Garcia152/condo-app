import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole, MembershipStatus } from '@condo-app/shared-types';
import {
  assertApprovedMembership,
  type AccessUser,
} from '../../common/access/request-access.policy';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCondominiumDto } from './dto/create-condominium.dto';
import { UpdateCondominiumDto } from './dto/update-condominium.dto';
import { FilterCondominiumDto } from './dto/filter-condominium.dto';
import { CondominiumResponseDto } from './dto/condominium-response.dto';
import { JoinCondominiumResponseDto } from './dto/join-condominium-response.dto';
import { MemberResponseDto } from './dto/member-response.dto';
import { DashboardStatsDto } from './dto/dashboard-stats.dto';

@Injectable()
export class CondominiumService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCondominiumDto): Promise<CondominiumResponseDto> {
    const existing = await this.prisma.condominium.findUnique({
      where: { cnpj: dto.cnpj },
    });
    if (existing) {
      throw new ConflictException('CNPJ já cadastrado');
    }

    const condo = await this.prisma.condominium.create({
      data: {
        name: dto.name,
        cnpj: dto.cnpj,
        address: dto.address,
      },
    });

    return this.toResponse(condo);
  }

  async findAll(
    filter: FilterCondominiumDto = {},
  ): Promise<CondominiumResponseDto[]> {
    const condos = await this.prisma.condominium.findMany({
      where: filter.search
        ? {
            OR: [
              { name: { contains: filter.search, mode: 'insensitive' } },
              { address: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { name: 'asc' },
    });
    return condos.map((c) => this.toResponse(c));
  }

  async findOne(id: string): Promise<CondominiumResponseDto> {
    const condominium = await this.prisma.condominium.findUnique({
      where: { id },
    });
    if (!condominium) {
      throw new NotFoundException(`Condomínio ${id} não encontrado`);
    }
    return this.toResponse(condominium);
  }

  async join(
    condominiumId: string,
    user: { id: string; role: string; condominiumId: string | null },
  ): Promise<JoinCondominiumResponseDto> {
    if (user.role !== UserRole.RESIDENT) {
      throw new ForbiddenException(
        'Apenas moradores podem solicitar entrada em um condomínio',
      );
    }

    if (user.condominiumId) {
      throw new ForbiddenException('Você já pertence a um condomínio');
    }

    const condominium = await this.prisma.condominium.findUnique({
      where: { id: condominiumId },
    });
    if (!condominium) {
      throw new NotFoundException(`Condomínio ${condominiumId} não encontrado`);
    }

    const membership = await this.prisma.condominiumMembership.upsert({
      where: {
        userId_condominiumId: {
          userId: user.id,
          condominiumId,
        },
      },
      update: {
        status: MembershipStatus.PENDING,
        approvedById: null,
        approvedAt: null,
      },
      create: {
        userId: user.id,
        condominiumId,
        status: MembershipStatus.PENDING,
      },
    });

    return { status: membership.status };
  }

  async findMembers(
    condominiumId: string,
    status: MembershipStatus | undefined,
    user: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<MemberResponseDto[]> {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.SYNDIC) {
      throw new ForbiddenException('Acesso negado');
    }

    if (user.role === UserRole.SYNDIC) {
      assertApprovedMembership(user);

      if (user.condominiumId !== condominiumId) {
        throw new ForbiddenException(
          'Você só pode gerenciar membros do seu condomínio',
        );
      }
    }

    const members = await this.prisma.condominiumMembership.findMany({
      where: {
        condominiumId,
        ...(status ? { status } : {}),
      },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.user.role,
      status: m.status,
      createdAt: m.createdAt,
      approvedAt: m.approvedAt,
    }));
  }

  async getStats(
    condominiumId: string,
    user: AccessUser,
  ): Promise<DashboardStatsDto> {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.SYNDIC) {
      throw new ForbiddenException('Acesso negado');
    }

    if (user.role === UserRole.SYNDIC) {
      assertApprovedMembership(user);

      if (user.condominiumId !== condominiumId) {
        throw new ForbiddenException(
          'Você só pode ver estatísticas do seu condomínio',
        );
      }
    }

    await this.findOne(condominiumId);

    const [requestStatusGroups, requestAreaGroups, memberGroups, memberRoles] =
      await Promise.all([
        this.prisma.request.groupBy({
          by: ['status'],
          where: { condominiumId },
          _count: { _all: true },
        }),
        this.prisma.request.groupBy({
          by: ['area'],
          where: { condominiumId },
          _count: { _all: true },
        }),
        this.prisma.condominiumMembership.groupBy({
          by: ['status'],
          where: { condominiumId },
          _count: { _all: true },
        }),
        this.prisma.condominiumMembership.findMany({
          where: { condominiumId },
          select: { user: { select: { role: true } } },
        }),
      ]);

    const requestsTotal = requestStatusGroups.reduce(
      (sum, g) => sum + g._count._all,
      0,
    );
    const membersTotal = memberGroups.reduce(
      (sum, g) => sum + g._count._all,
      0,
    );

    const byRole: Partial<Record<UserRole, number>> = {};
    for (const { user: u } of memberRoles) {
      byRole[u.role] = (byRole[u.role] ?? 0) + 1;
    }

    return {
      requests: {
        total: requestsTotal,
        byStatus: Object.fromEntries(
          requestStatusGroups.map((g) => [g.status, g._count._all]),
        ),
        byArea: Object.fromEntries(
          requestAreaGroups.map((g) => [g.area, g._count._all]),
        ),
      },
      users: {
        total: membersTotal,
        byMembershipStatus: Object.fromEntries(
          memberGroups.map((g) => [g.status, g._count._all]),
        ),
        byRole,
      },
    };
  }

  async update(
    id: string,
    dto: UpdateCondominiumDto,
    user: AccessUser,
  ): Promise<CondominiumResponseDto> {
    if (user.role === UserRole.SYNDIC) {
      assertApprovedMembership(user);

      if (user.condominiumId !== id) {
        throw new ForbiddenException('Você só pode editar o seu condomínio');
      }
    }

    await this.findOne(id);
    const condo = await this.prisma.condominium.update({
      where: { id },
      data: dto,
    });
    return this.toResponse(condo);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.condominium.delete({ where: { id } });
  }

  private toResponse(condo: {
    id: string;
    name: string;
    cnpj: string;
    address: string;
  }): CondominiumResponseDto {
    return {
      id: condo.id,
      name: condo.name,
      address: condo.address,
    };
  }
}
