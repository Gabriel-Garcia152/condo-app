import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
  MembershipStatus,
} from '@condo-app/shared-types';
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
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<JoinCondominiumResponseDto> {
    // Gate por papel **efetivo**: vale para `RESIDENT` e `SYNDIC`. O síndico
    // profissional atende vários condomínios, então prendê-lo ao primeiro
    // condomínio onde foi promovido o deixava sem caminho para o segundo —
    // mesmo caso de negócio que motivou adiar `WORKER` na seção 4.1.
    // `PLATFORM_ADMIN`/`WORKER` seguem bloqueados, como decidido na 4.1.
    if (
      user.role !== CondominiumRole.RESIDENT &&
      user.role !== CondominiumRole.SYNDIC
    ) {
      throw new ForbiddenException(
        'Apenas moradores e síndicos podem solicitar entrada em um condomínio',
      );
    }

    const condominium = await this.prisma.condominium.findUnique({
      where: { id: condominiumId },
    });
    if (!condominium) {
      throw new NotFoundException(`Condomínio ${condominiumId} não encontrado`);
    }

    const existing = await this.prisma.condominiumMembership.findUnique({
      where: { userId_condominiumId: { userId: user.id, condominiumId } },
      select: { status: true, role: true },
    });

    // Já aprovado aqui: idempotente. Sem isso o `upsert` rebaixaria para
    // `PENDING`, e o próprio síndico poderia derrubar o próprio acesso
    // chamando `join()` no condomínio onde já é síndico.
    if (existing?.status === MembershipStatus.APPROVED) {
      return { status: existing.status };
    }

    // O vínculo novo nasce `RESIDENT` (default do schema). A promoção a
    // `SYNDIC` é do condomínio receptor, na aprovação — `join()` não concede
    // papel. O `upsert` também cobre o reenvio de um pedido pendente.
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
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<MemberResponseDto[]> {
    if (
      user.role !== GlobalRole.PLATFORM_ADMIN &&
      user.role !== CondominiumRole.SYNDIC
    ) {
      throw new ForbiddenException('Acesso negado');
    }

    if (user.role === CondominiumRole.SYNDIC) {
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
        // A role vem da **membership**, não de `User.role` — a coluna nem
        // existe mais desde a divisão do enum. Ler de `user` fazia o Prisma
        // rejeitar a query inteira ("Unknown field `role` for select
        // statement on model `User`"), o que derrubava a aba Moradores com
        // 500 para o síndico — justamente o usuário que precisa aprovar
        // entrada. E seria o campo errado mesmo se existisse: o cargo é por
        // condomínio, então tem de sair da linha do vínculo.
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      status: m.status,
      createdAt: m.createdAt,
      approvedAt: m.approvedAt,
    }));
  }

  async getStats(
    condominiumId: string,
    user: AccessUser,
  ): Promise<DashboardStatsDto> {
    if (
      user.role !== GlobalRole.PLATFORM_ADMIN &&
      user.role !== CondominiumRole.SYNDIC
    ) {
      throw new ForbiddenException('Acesso negado');
    }

    if (user.role === CondominiumRole.SYNDIC) {
      assertApprovedMembership(user);

      if (user.condominiumId !== condominiumId) {
        throw new ForbiddenException(
          'Você só pode ver estatísticas do seu condomínio',
        );
      }
    }

    await this.findOne(condominiumId);

    const [
      requestStatusGroups,
      requestAreaGroups,
      memberGroups,
      memberRoleGroups,
    ] = await Promise.all([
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
      this.prisma.condominiumMembership.groupBy({
        by: ['role'],
        // A role contada é sempre a **do vínculo**, nunca a global do usuário:
        // um `PLATFORM_ADMIN` com vínculo aqui não pode virar morador na
        // estatística. Os caminhos de escrita já recusam a combinação
        // (`create`, `update`, `addMembership`), mas o filtro protege a
        // leitura: se um dado inconsistente entrar por migration ou ajuste
        // manual, ele não aparece como morador — e a checagem pós-migration da
        // §7 do plano é que denuncia a invasão.
        where: { condominiumId, user: { platformRole: null } },
        _count: { _all: true },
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

    // A role contada é sempre a **do vínculo**, nunca a global do usuário: um
    // `PLATFORM_ADMIN` com vínculo aqui não deve aparecer como `RESIDENT`.
    const byRole: Partial<Record<CondominiumRole, number>> = {};
    for (const g of memberRoleGroups) {
      byRole[g.role] = (byRole[g.role] ?? 0) + g._count._all;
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
        byCondominiumRole: byRole,
      },
    };
  }

  /**
   * Detalhes completos para quem administra o condomínio, incluindo o CNPJ.
   * O `findOne` é público e por isso não devolve o documento; a tela de
   * edição precisa dele, e essa tela é justamente a que exige autorização —
   * daí a rota separada em vez de alargar a resposta pública.
   */
  async findDetails(
    id: string,
    user: AccessUser,
  ): Promise<CondominiumResponseDto> {
    const condo = await this.assertCanManage(id, user);
    return this.toResponse(condo, { includeCnpj: true });
  }

  async update(
    id: string,
    dto: UpdateCondominiumDto,
    user: AccessUser,
  ): Promise<CondominiumResponseDto> {
    await this.assertCanManage(id, user);

    if (dto.cnpj !== undefined) {
      const owner = await this.prisma.condominium.findUnique({
        where: { cnpj: dto.cnpj },
        select: { id: true },
      });
      // A mesma checagem do `create`, que sem ela estoura P2002 e vira 500.
      // Exclui o próprio registro: salvar o formulário sem mexer no CNPJ não
      // pode ser recusado como duplicado de si mesmo.
      if (owner && owner.id !== id) {
        throw new ConflictException('CNPJ já cadastrado');
      }
    }

    const condo = await this.prisma.condominium.update({
      where: { id },
      data: dto,
    });
    return this.toResponse(condo, { includeCnpj: true });
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.condominium.delete({ where: { id } });
  }

  /**
   * SYNDIC edita/consulta o próprio condomínio e precisa de vínculo aprovado;
   * `PLATFORM_ADMIN` administra qualquer um sem vínculo (a policy faz
   * early-return). O `update` e o `findDetails` compartilham a regra para não
   * divergirem — um endpoint de leitura com autorização mais frouxa que a
   * escrita vazaria o dado que a escrita protege.
   */
  private async assertCanManage(
    id: string,
    user: AccessUser,
  ): Promise<{
    id: string;
    name: string;
    cnpj: string;
    address: string;
  }> {
    if (user.role === CondominiumRole.SYNDIC) {
      assertApprovedMembership(user);

      if (user.condominiumId !== id) {
        throw new ForbiddenException('Você só pode editar o seu condomínio');
      }
    }

    // Devolve o registro cru (com `cnpj`) em vez do `CondominiumResponseDto`,
    // que é a projeção pública sem o documento. O `assertCanManage` é o único
    // ponto que busca o condomínio para as rotas de administração, então a
    // existência e a autorização são checadas juntas.
    const condo = await this.prisma.condominium.findUnique({ where: { id } });
    if (!condo) {
      throw new NotFoundException(`Condomínio ${id} não encontrado`);
    }
    return condo;
  }

  private toResponse(
    condo: {
      id: string;
      name: string;
      cnpj: string;
      address: string;
    },
    options: { includeCnpj?: boolean } = {},
  ): CondominiumResponseDto {
    return {
      id: condo.id,
      name: condo.name,
      address: condo.address,
      ...(options.includeCnpj ? { cnpj: condo.cnpj } : {}),
    };
  }
}
