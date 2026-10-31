import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
  MembershipStatus,
  ServiceArea,
} from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '@prisma/client';
import {
  resolveUserContext,
  type ContextMembership,
} from '../../common/access/resolve-user-context';
import { StorageServiceFacade } from '../storage/storage.service';
import { SUPABASE_ADMIN_CLIENT } from '../auth/supabase/supabase.constants';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserAccessDto } from './dto/update-user-access.dto';
import { CreateUserMembershipDto } from './dto/create-user-membership.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { FilterUsersDto } from './dto/filter-user.dto';
import {
  UserResponseDto,
  UserMembershipSummaryDto,
} from './dto/user-response.dto';
import { UserProspectResponseDto } from './dto/user-prospect-response.dto';
import { isAllowedImage } from '../../common/utils/file-type.util';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(SUPABASE_ADMIN_CLIENT) private readonly admin: SupabaseClient,
    private readonly storage: StorageServiceFacade,
  ) {}

  async create(dto: CreateUserDto): Promise<UserResponseDto> {
    // Valida as dependências locais antes de criar uma identidade no GoTrue.
    // A criação externa não participa da transação Prisma.
    if (dto.platformRole === GlobalRole.WORKER) {
      if (!dto.companyId || !dto.trade || !dto.phone) {
        throw new BadRequestException(
          'Prestador de serviços precisa de companyId, trade e phone',
        );
      }
      const company = await this.prisma.company.findUnique({
        where: { id: dto.companyId },
        select: { id: true },
      });
      if (!company) {
        throw new BadRequestException(
          'Empresa informada no vínculo não encontrada',
        );
      }
    }

    const userMetadata: Record<string, string> = { name: dto.name };
    if (dto.condominiumId) userMetadata.condominiumId = dto.condominiumId;
    if (dto.companyId) userMetadata.companyId = dto.companyId;

    const { data, error } = await this.admin.auth.admin.createUser({
      email: dto.email,
      password: dto.password,
      email_confirm: true,
      user_metadata: userMetadata,
    });

    if (error) {
      if (error.message?.toLowerCase().includes('already registered')) {
        throw new ConflictException('Dados inválidos ou já utilizados');
      }
      throw new ConflictException('Não foi possível criar o usuário');
    }

    // O trigger criou User (platformRole null) + membership PENDING; aqui
    // ajusta a semântica real e aprova o vínculo (fluxo de admin).
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: data.user.id },
          data: {
            platformRole: dto.platformRole ?? null,
            phone: dto.phone ?? null,
          },
        });

        if (dto.platformRole === GlobalRole.WORKER) {
          await tx.companyMembership.upsert({
            where: {
              userId_companyId: {
                userId: data.user.id,
                companyId: dto.companyId!,
              },
            },
            update: { trade: dto.trade! },
            create: {
              userId: data.user.id,
              companyId: dto.companyId!,
              trade: dto.trade!,
            },
          });
        }

        if (dto.condominiumId) {
          await tx.condominiumMembership.update({
            where: {
              userId_condominiumId: {
                userId: data.user.id,
                condominiumId: dto.condominiumId,
              },
            },
            data: {
              status: MembershipStatus.APPROVED,
              role: dto.role ?? CondominiumRole.RESIDENT,
              approvedAt: new Date(),
            },
          });
        }
      });
    } catch (error) {
      await this.compensateFailedCreation(data.user.id);
      throw error;
    }

    return this.findOne(data.user.id);
  }

  private async compensateFailedCreation(userId: string): Promise<void> {
    try {
      const { error } = await this.admin.auth.admin.deleteUser(userId);
      if (error) {
        throw error;
      }
      // A trigger created the public row when GoTrue created the identity;
      // this database deletion is not coupled to deleting auth.users.
      await this.prisma.user.deleteMany({ where: { id: userId } });
    } catch (cleanupError) {
      this.logger.error(
        `Falha ao compensar criação do usuário ${userId}; desativando acesso local`,
        cleanupError instanceof Error
          ? cleanupError.stack
          : String(cleanupError),
      );
      await this.prisma.user
        .updateMany({ where: { id: userId }, data: { isActive: false } })
        .catch((disableError: unknown) => {
          this.logger.error(
            `Falha ao desativar usuário órfão ${userId}`,
            disableError instanceof Error
              ? disableError.stack
              : String(disableError),
          );
        });
    }
  }

  async findAll(
    filterDto: FilterUsersDto,
    actor?: { role: EffectiveRole; condominiumId: string | null },
  ): Promise<UserResponseDto[]> {
    const where: Prisma.UserWhereInput = {};
    if (filterDto.platformRole) {
      where.platformRole = filterDto.platformRole;
    }

    // Condições de vínculo num único `some`. Filtra por membership, não por
    // `User.condominiumId`: o ponteiro é o condomínio *ativo* de cada pessoa,
    // então filtrar por ele esconderia quem tem vínculo aprovado aqui mas está
    // ativo em outro condomínio.
    const membershipWhere: Prisma.CondominiumMembershipWhereInput = {};

    if (filterDto.role) {
      membershipWhere.role = filterDto.role;
    }

    if (actor?.role === CondominiumRole.SYNDIC) {
      // O escopo do síndico sempre vence o filtro da query: ele não pode
      // listar moradores de outro condomínio passando `condominiumId`.
      membershipWhere.condominiumId = actor.condominiumId ?? undefined;
      membershipWhere.status = MembershipStatus.APPROVED;
    } else if (filterDto.condominiumId) {
      membershipWhere.condominiumId = filterDto.condominiumId;
    }

    if (Object.keys(membershipWhere).length > 0) {
      where.memberships = { some: membershipWhere };
    }

    const users = await this.prisma.user.findMany({
      where,
      include: {
        memberships: {
          include: { condominium: { select: { name: true } } },
          orderBy: { createdAt: 'asc' },
        },
        companyMemberships: {
          include: { company: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    // `membershipsWithStatus` é campo de tela de administração: ele carrega
    // pendente e recusado, o que é exatamente o que um síndico não deve ver
    // sobre os vizinhos. Quem não é admin global recebe a lista de aprovados
    // já cortada no próprio condomínio.
    const isPlatformAdmin = actor?.role === GlobalRole.PLATFORM_ADMIN;
    const visibleCondominiumId = actor?.condominiumId ?? undefined;

    return users.map((u) =>
      this.toResponse(u, {
        includeAllMemberships: isPlatformAdmin,
        ...(isPlatformAdmin ? {} : { visibleCondominiumId }),
      }),
    );
  }

  async findOne(
    id: string,
    actor?: { role: EffectiveRole; condominiumId: string | null },
  ): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        memberships: {
          include: { condominium: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        },
        companyMemberships: {
          include: { company: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!user) {
      throw new NotFoundException(`Usuário ${id} não encontrado`);
    }

    if (actor?.role === CondominiumRole.SYNDIC) {
      // Só por vínculo. A versão anterior comparava ponteiros ativos
      // (`user.condominiumId === actor.condominiumId`), o que dava `true`
      // quando os dois eram `null` e deixava um síndico sem condomínio ativo
      // ler qualquer usuário sem condomínio ativo.
      const belongs = user.memberships.some(
        (m) => m.condominiumId === actor.condominiumId,
      );
      if (!belongs) {
        throw new ForbiddenException(
          'Você só pode acessar usuários do seu condomínio',
        );
      }
    }

    // Mesma resposta que `findAll`: a rota é compartilhada com o síndico, e sem
    // o corte ele leria em que outros condomínios o morador da própria portaria
    // está vinculado. `membershipsWithStatus` continua exclusivo do admin
    // global, que precisa ver pendente e recusado para administrar.
    const isPlatformAdmin = actor?.role === GlobalRole.PLATFORM_ADMIN;

    return this.toResponse(user, {
      includeAllMemberships: isPlatformAdmin,
      ...(isPlatformAdmin
        ? {}
        : { visibleCondominiumId: actor?.condominiumId ?? undefined }),
    });
  }

  async update(id: string, dto: UpdateUserDto): Promise<UserResponseDto> {
    const current = await this.findOne(id);

    // Trocar o nível global mexe no escopo por definição: um admin global ou um
    // prestador não pertence a condomínio nenhum. Sem isto, rebaixar alguém para
    // "usuário comum" deixaria o ponteiro apontando para o condomínio anterior
    // e o admin veria um usuário comum preso num condomínio — a mesma
    // inconsistência que a migration de normalização removeu do banco.
    const globalRoleChanging = dto.platformRole !== undefined;
    if (globalRoleChanging && dto.platformRole !== null) {
      const companyId = dto.companyId ?? current.companyId;
      if (dto.platformRole === GlobalRole.WORKER && !companyId) {
        throw new BadRequestException(
          'Prestador de serviços precisa estar vinculado a uma empresa',
        );
      }
      if (
        dto.platformRole === GlobalRole.WORKER &&
        !dto.trade &&
        !current.trade
      ) {
        throw new BadRequestException(
          'Prestador de serviços precisa informar a área de atuação (trade)',
        );
      }
      // Cargo global não convive com vínculo de condomínio (§4.1). Antes disto
      // a promoção zerava só o ponteiro e os vínculos sobreviviam: o aprovado
      // continuava na roster e nas estatísticas, e o pendente continuava
      // aparecendo como pedido de entrada, para alguém cujo cargo é global e
      // cuja membership é inerte. Apagar os vínculos aqui seria mais curto, mas
      // o admin não teria como saber que o histórico dele sumiu — recusar
      // devolve o problema para quem decide. O filtro de `getStats` cobre o
      // resto: um dado inconsistente que entre por fora não vira morador na
      // estatística.
      const link = await this.prisma.condominiumMembership.findFirst({
        where: { userId: id },
        select: { id: true },
      });
      if (link) {
        throw new BadRequestException(
          'Remova os vínculos de condomínio antes de dar um cargo global',
        );
      }
      // O mesmo PATCH não pode reconectar o que a recusa acima proíbe, senão
      // bastaria mandar `condominiumId` junto para furar a regra. Não é preciso
      // soltar o ponteiro aqui: sem vínculo nenhum, `resolveUserContext` já o
      // devolve como `null` (ponteiro pendurado), então ele nasce zerado.
      if (dto.condominiumId) {
        throw new BadRequestException(
          'Usuário com cargo global não pode ter vínculo de condomínio',
        );
      }
    }
    if (globalRoleChanging && dto.platformRole === null) {
      if (
        dto.condominiumId === undefined &&
        !current.condominiumId &&
        current.memberships?.length
      ) {
        const fallback = await this.firstApprovedCondominiumId(id);
        dto = { ...dto, condominiumId: fallback };
      }
    }

    if (dto.password) {
      const { error } = await this.admin.auth.admin.updateUserById(id, {
        password: dto.password,
      });
      if (error) {
        throw new BadRequestException(
          'Não foi possível atualizar a senha no provedor de identidade',
        );
      }
    }

    const data: Prisma.UserUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.platformRole !== undefined) data.platformRole = dto.platformRole;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.condominiumId !== undefined) {
      data.condominium = dto.condominiumId
        ? { connect: { id: dto.condominiumId } }
        : { disconnect: true };
    }

    await this.prisma.user.update({ where: { id }, data });

    // Vínculo empresa↔prestador segue o cargo global (revisão 4.1): WORKER
    // exige CompanyMembership; sair de WORKER (ou virar PLATFORM_ADMIN)
    // remove o vínculo.
    const resolvedRole =
      dto.platformRole !== undefined ? dto.platformRole : current.platformRole;

    if (resolvedRole === GlobalRole.WORKER) {
      const companyId = dto.companyId ?? current.companyId;
      if (!companyId) {
        throw new BadRequestException(
          'Prestador de serviços precisa estar vinculado a uma empresa',
        );
      }
      const trade = dto.trade ?? current.trade;
      if (!trade) {
        throw new BadRequestException(
          'Prestador de serviços precisa informar a área de atuação (trade)',
        );
      }
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true },
      });
      if (!company) {
        throw new BadRequestException(
          'Empresa informada no vínculo não encontrada',
        );
      }
      await this.prisma.$transaction([
        this.prisma.companyMembership.upsert({
          where: { userId_companyId: { userId: id, companyId } },
          update: { trade },
          create: { userId: id, companyId, trade },
        }),
        // Escopo de prestador é especialista: um único vínculo de empresa.
        this.prisma.companyMembership.deleteMany({
          where: { userId: id, companyId: { not: companyId } },
        }),
      ]);
    } else if (dto.platformRole !== undefined) {
      // Troca de cargo global para algo que não é prestador (null/PLATFORM_ADMIN)
      // remove o vínculo de empresa.
      await this.prisma.companyMembership.deleteMany({ where: { userId: id } });
    }

    // `role` do body é a role de condomínio: vale para a membership ativa.
    if (dto.role !== undefined) {
      const { condominiumId } = (await this.prisma.user.findUnique({
        where: { id },
        select: { condominiumId: true },
      })) ?? { condominiumId: null };
      if (condominiumId) {
        await this.prisma.condominiumMembership.update({
          where: {
            userId_condominiumId: { userId: id, condominiumId },
          },
          data: { role: dto.role },
        });
      }
    }

    return this.toResponse(await this.loadForResponse(id));
  }

  async findProspects(): Promise<UserProspectResponseDto[]> {
    const memberships = await this.prisma.condominiumMembership.findMany({
      where: { status: MembershipStatus.PENDING },
      include: {
        user: {
          select: { id: true, name: true, email: true, platformRole: true },
        },
        condominium: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return memberships.map((m) => ({
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      condominiumId: m.condominium.id,
      condominiumName: m.condominium.name,
      requestedAt: m.createdAt.toISOString(),
    }));
  }

  async updateAccess(
    targetUserId: string,
    dto: UpdateUserAccessDto,
    actor: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<UserResponseDto> {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!target) {
      throw new NotFoundException(`Usuário ${targetUserId} não encontrado`);
    }

    let condominiumId = dto.condominiumId;
    if (actor.role === CondominiumRole.SYNDIC) {
      if (!actor.condominiumId) {
        throw new ForbiddenException('Síndico sem condomínio vinculado');
      }
      condominiumId = actor.condominiumId;

      if (target.id === actor.id) {
        throw new ForbiddenException(
          'Síndico não pode alterar o próprio acesso',
        );
      }

      // Nenhum cargo global, não só admin: a permission de quem é prestador
      // é dada pela empresa, e o vínculo de condomínio é inerte para ele — o
      // síndico não tem o que aprovar ali, só o que confundir.
      if (target.platformRole) {
        throw new ForbiddenException(
          'Síndico não pode alterar o acesso de usuários com cargo global',
        );
      }

      const actorMembership =
        await this.prisma.condominiumMembership.findUnique({
          where: {
            userId_condominiumId: {
              userId: actor.id,
              condominiumId,
            },
          },
          select: { status: true },
        });
      if (actorMembership?.status !== MembershipStatus.APPROVED) {
        throw new ForbiddenException(
          'Síndico precisa de cadastro aprovado no condomínio',
        );
      }
    }
    if (!condominiumId) {
      throw new BadRequestException('condominiumId é obrigatório');
    }

    const membership = await this.prisma.condominiumMembership.findUnique({
      where: {
        userId_condominiumId: {
          userId: targetUserId,
          condominiumId,
        },
      },
    });
    if (!membership) {
      throw new NotFoundException('Vínculo com o condomínio não encontrado');
    }

    if (dto.status === MembershipStatus.APPROVED) {
      // Aprovar um vínculo **secundário** não pode roubar o escopo de quem já
      // tem condomínio ativo: o ponteiro é o que a policy lê, e trocá-lo aqui
      // mudaria o que a pessoa enxerga sem ela pedir nada — quem tem dois
      // vínculos escolhe o ativo pelo menu.
      //
      // Vazio é o outro caso, e o oposto: a pessoa está esperando exatamente
      // esta aprovação, então o condomínio aprovado é quem ocupa o ponteiro.
      // Buscar "outro aprovado" aqui — além de não haver outro, já que ela não
      // tem condomínio nenhum — deixaria o ponteiro `null` depois de um pedido
      // recém-aprovado, e a pessoa continuaria trancada no painel sem nenhuma
      // forma de sair disso.
      const nextActiveId = target.condominiumId ?? condominiumId;

      await this.prisma.$transaction([
        this.prisma.condominiumMembership.update({
          where: { id: membership.id },
          data: {
            status: MembershipStatus.APPROVED,
            role: dto.role ?? membership.role,
            approvedById: actor.id,
            approvedAt: new Date(),
          },
        }),
        ...(nextActiveId !== target.condominiumId
          ? [
              this.prisma.user.update({
                where: { id: targetUserId },
                data: { condominiumId: nextActiveId },
              }),
            ]
          : []),
      ]);
    } else if (dto.status === MembershipStatus.REJECTED) {
      // Rejeitar o condomínio ativo não pode deixar a pessoa órfã sem escopo
      // nenhum: cai para outro vínculo aprovado, se houver, senão para null.
      const nextActiveId =
        target.condominiumId === condominiumId
          ? await this.firstApprovedCondominiumId(targetUserId, condominiumId)
          : target.condominiumId;

      await this.prisma.$transaction([
        this.prisma.condominiumMembership.update({
          where: { id: membership.id },
          data: {
            status: MembershipStatus.REJECTED,
            approvedById: actor.id,
            approvedAt: new Date(),
          },
        }),
        ...(nextActiveId !== target.condominiumId
          ? [
              this.prisma.user.update({
                where: { id: targetUserId },
                data: { condominiumId: nextActiveId },
              }),
            ]
          : []),
      ]);
    } else {
      throw new BadRequestException(
        'Status inválido — use APPROVED ou REJECTED',
      );
    }

    return this.findOne(targetUserId, actor);
  }

  /**
   * Primeiro vínculo aprovado do usuário, em ordem de criação.
   *
   * Usado para ocupar o condomínio ativo quando o vínculo recém-aprovado ou
   * recém-recusado era o único escopo. Não precisa excluir o vínculo em
   * questão: o filtro `APPROVED` já o descarta, já que ele ainda não foi
   * gravado quando a consulta roda.
   */
  /**
   * Próximo condomínio ativo quando o atual deixa de valer (vínculo rejeitado
   * ou removido).
   *
   * `excludeCondominiumId` é obrigatório na prática, não opcional: o vínculo
   * que está saindo continua `APPROVED` no banco até a transação terminar, e
   * sem excluí-lo esta query devolveria justamente o condomínio que
   * estamos tentando abandonar — o ponteiro migraria para ele e o usuário
   * ficaria preso no escopo que o admin acabou de tirar.
   */
  private async firstApprovedCondominiumId(
    userId: string,
    excludeCondominiumId?: string,
  ): Promise<string | null> {
    const fallback = await this.prisma.condominiumMembership.findFirst({
      where: {
        userId,
        status: MembershipStatus.APPROVED,
        ...(excludeCondominiumId
          ? { condominiumId: { not: excludeCondominiumId } }
          : {}),
      },
      orderBy: { createdAt: 'asc' },
      select: { condominiumId: true },
    });
    return fallback?.condominiumId ?? null;
  }

  async updateMe(id: string, dto: UpdateMeDto): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`Usuário ${id} não encontrado`);
    }

    await this.prisma.user.update({ where: { id }, data: { name: dto.name } });
    return this.toResponse(await this.loadForResponse(id));
  }

  /**
   * Admin cria (ou promove) um vínculo direto, já `APPROVED`.
   *
   * O `join()` não servia aqui: ele exige papel efetivo `RESIDENT`/`SYNDIC` e
   * sempre nasce `PENDING`, então um admin de plataforma — que não pertence a
   * condomínio nenhum — não tinha caminho para vincular alguém a um prédio, e
   * o `updateAccess` só transiciona vínculos que já existem. É o que a tela de
   * permissões usa no botão "Adicionar vínculo".
   */
  async addMembership(
    targetUserId: string,
    dto: CreateUserMembershipDto,
    actor: { id: string; role: EffectiveRole },
  ): Promise<UserResponseDto> {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, condominiumId: true, platformRole: true },
    });
    if (!target) {
      throw new NotFoundException(`Usuário ${targetUserId} não encontrado`);
    }

    // Cargo global é escopo da plataforma (ou da empresa de serviços): quem
    // tem um não pertence a condomínio nenhum. O vínculo seria inerte — a
    // policy faz early-return para cargo global — então ele só entraria na
    // roster e nas estatísticas como um morador que não existe. Vale para os
    // dois cargos, e a promoção recusa o mesmo combo (ver `update`), senão o
    // admin criaria por um caminho o que o outro proíbe. Remover vínculo, ao
    // contrário, segue liberado: é por aqui que um combo legado se limpa.
    if (target.platformRole) {
      throw new BadRequestException(
        'Usuário com cargo global não pode ter vínculo de condomínio',
      );
    }

    if (
      actor.id === targetUserId &&
      target.condominiumId === dto.condominiumId
    ) {
      throw new BadRequestException('O usuário já pertence a este condomínio');
    }

    const condominium = await this.prisma.condominium.findUnique({
      where: { id: dto.condominiumId },
      select: { id: true },
    });
    if (!condominium) {
      throw new NotFoundException(
        `Condomínio ${dto.condominiumId} não encontrado`,
      );
    }

    const role = dto.role ?? CondominiumRole.RESIDENT;

    // `upsert` em vez de `create`: revogar depois e revincular não pode falhar
    // por causa da chave única `(userId, condominiumId)`, e um pedido pendente
    // que o admin aprova é exatamente o mesmo par.
    await this.prisma.condominiumMembership.upsert({
      where: {
        userId_condominiumId: {
          userId: targetUserId,
          condominiumId: dto.condominiumId,
        },
      },
      update: {
        status: MembershipStatus.APPROVED,
        role,
        approvedById: actor.id,
        approvedAt: new Date(),
      },
      create: {
        userId: targetUserId,
        condominiumId: dto.condominiumId,
        status: MembershipStatus.APPROVED,
        role,
        approvedById: actor.id,
        approvedAt: new Date(),
      },
    });

    // Preenche o escopo só se estiver vazio: vincular a um segundo condomínio
    // não pode tirar a pessoa do primeiro (mesma regra do `updateAccess`).
    if (!target.condominiumId) {
      await this.prisma.user.update({
        where: { id: targetUserId },
        data: { condominiumId: dto.condominiumId },
      });
    }

    return this.toResponse(await this.loadForResponse(targetUserId), {
      includeAllMemberships: true,
    });
  }

  /**
   * Admin remove um vínculo.
   *
   * Migra o condomínio ativo para outro aprovado em vez de zerar, pelo mesmo
   * motivo do `updateAccess`: sem isso a pessoa ficaria logada e sem escopo,
   * com o `resolveUserContext` caindo no fallback `RESIDENT` sem vínculo.
   */
  async removeMembership(
    targetUserId: string,
    condominiumId: string,
  ): Promise<UserResponseDto> {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, condominiumId: true },
    });
    if (!target) {
      throw new NotFoundException(`Usuário ${targetUserId} não encontrado`);
    }

    const membership = await this.prisma.condominiumMembership.findUnique({
      where: { userId_condominiumId: { userId: targetUserId, condominiumId } },
      select: { id: true },
    });
    if (!membership) {
      throw new NotFoundException('Vínculo com o condomínio não encontrado');
    }

    const nextActiveId =
      target.condominiumId === condominiumId
        ? await this.firstApprovedCondominiumId(targetUserId, condominiumId)
        : target.condominiumId;

    await this.prisma.$transaction([
      this.prisma.condominiumMembership.delete({
        where: { id: membership.id },
      }),
      ...(nextActiveId !== target.condominiumId
        ? [
            this.prisma.user.update({
              where: { id: targetUserId },
              data: { condominiumId: nextActiveId },
            }),
          ]
        : []),
    ]);

    return this.toResponse(await this.loadForResponse(targetUserId), {
      includeAllMemberships: true,
    });
  }

  /**
   * Vínculos aprovados do próprio usuário, para o switcher de condomínio.
   * Não inclui `PENDING`: a pessoa não deve trocar para onde ainda não foi
   * aprovada.
   */
  async findMyCondominiums(id: string): Promise<UserMembershipSummaryDto[]> {
    const memberships = await this.prisma.condominiumMembership.findMany({
      where: { userId: id, status: MembershipStatus.APPROVED },
      include: { condominium: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });

    return memberships.map((m) => ({
      condominiumId: m.condominium.id,
      condominiumName: m.condominium.name,
      role: m.role,
      status: m.status,
    }));
  }

  /**
   * Troca o condomínio ativo. Só aceita vínculo próprio e aprovado — sem
   * isso daria para injetar um `condominiumId` arbitrário e ler dados de
   * outro condomínio, já que `User.condominiumId` é lido como escopo em toda
   * a policy.
   */
  async switchCondominium(
    id: string,
    condominiumId: string,
  ): Promise<UserResponseDto> {
    const membership = await this.prisma.condominiumMembership.findUnique({
      where: { userId_condominiumId: { userId: id, condominiumId } },
      select: { status: true },
    });

    if (!membership) {
      throw new NotFoundException('Você não pertence a este condomínio');
    }
    if (membership.status !== MembershipStatus.APPROVED) {
      throw new ForbiddenException(
        'Seu cadastro neste condomínio ainda não foi aprovado',
      );
    }

    await this.prisma.user.update({ where: { id }, data: { condominiumId } });
    return this.toResponse(await this.loadForResponse(id));
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);

    await this.prisma.user.delete({ where: { id } });
    await this.admin.auth.admin.deleteUser(id).catch(() => {});
  }

  async updateAvatar(
    id: string,
    file: Express.Multer.File,
  ): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`Usuário ${id} não encontrado`);
    }

    if (!isAllowedImage(file.buffer)) {
      throw new BadRequestException(
        'Tipo de arquivo não suportado — envie JPEG, PNG, GIF ou WebP',
      );
    }

    if (user.avatarUrl) {
      const publicUrl = this.storage.getPublicUrl();
      const oldKey = user.avatarUrl.replace(publicUrl + '/', '');
      await this.storage.delete(oldKey).catch(() => {});
    }

    const result = await this.storage.upload({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      folder: 'avatars',
    });

    await this.prisma.user.update({
      where: { id },
      data: { avatarUrl: result.url },
    });

    return this.toResponse(await this.loadForResponse(id));
  }

  async getAvatarContentUrl(
    id: string,
    actor: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<string> {
    if (actor.id !== id) {
      if (
        actor.role !== GlobalRole.PLATFORM_ADMIN &&
        actor.role !== CondominiumRole.SYNDIC
      ) {
        throw new ForbiddenException('Você não pode acessar este avatar');
      }
      await this.findOne(id, actor);
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { avatarUrl: true },
    });
    if (!user?.avatarUrl) {
      throw new NotFoundException('Avatar não encontrado');
    }

    const oldUrlPrefix = `${this.storage.getPublicUrl()}/`;
    const key = user.avatarUrl.startsWith(oldUrlPrefix)
      ? user.avatarUrl.slice(oldUrlPrefix.length)
      : '';
    if (!key) {
      throw new NotFoundException('Avatar não encontrado');
    }
    return this.storage.getSignedUrl(key);
  }

  private loadForResponse(id: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id },
      include: {
        memberships: {
          include: { condominium: { select: { name: true } } },
          orderBy: { createdAt: 'asc' },
        },
        companyMemberships: {
          include: { company: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  private toResponse(
    user: {
      id: string;
      name: string;
      email: string;
      platformRole: GlobalRole | null;
      condominiumId: string | null;
      phone: string | null;
      avatarUrl: string | null;
      isActive: boolean;
      memberships?: Array<ContextMembership>;
      companyMemberships?: Array<{
        trade: ServiceArea;
        ratingAvg: Prisma.Decimal | null;
        ratingCount: number;
        company: { id: string; name: string };
      }>;
    },
    /**
     * Só o admin de plataforma pede. O contexto do próprio usuário recebe
     * `memberships` com os aprovados porque é isso que o seletor de condomínio
     * consome — oferecer um `PENDING` ali ofereceria trocar para um condomínio
     * onde a pessoa ainda não entrou.
     *
     * `visibleCondominiumId` corta a lista no condomínio de quem perguntou: um
     * síndico também pode chamar `GET /users`, e sem o corte ele veria em que
     * outros condomínios os moradores da própria portaria estão vinculados.
     */
    options: {
      includeAllMemberships?: boolean;
      visibleCondominiumId?: string;
    } = {},
  ): UserResponseDto {
    const context = resolveUserContext({
      platformRole: user.platformRole,
      condominiumId: user.condominiumId,
      memberships: user.memberships,
    });

    // Perfil de prestador deriva do vínculo de empresa ativo. `phone` é
    // pessoal e fica no User; `trade`/`ratingAvg`/`ratingCount` vivem na
    // CompanyMembership (padrão de CondominiumMembership).
    const membership = user.companyMemberships?.[0];

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: context.role,
      platformRole: user.platformRole,
      condominiumId: context.condominiumId,
      membershipStatus: context.membershipStatus,
      memberships: options.visibleCondominiumId
        ? context.approvedMemberships.filter(
            (m) => m.condominiumId === options.visibleCondominiumId,
          )
        : [...context.approvedMemberships],
      ...(options.includeAllMemberships
        ? {
            membershipsWithStatus: (user.memberships ?? [])
              .filter((m) => m.condominium)
              .map((m) => ({
                condominiumId: m.condominiumId,
                condominiumName: m.condominium!.name,
                role: m.role,
                status: m.status,
              })),
          }
        : {}),
      companyId: membership?.company.id ?? undefined,
      companyName: membership?.company.name,
      trade: membership?.trade ?? undefined,
      ratingAvg:
        membership?.ratingAvg != null
          ? Number(membership.ratingAvg)
          : undefined,
      ratingCount: membership?.ratingCount,
      phone: user.phone ?? undefined,
      avatarUrl: user.avatarUrl ? `/api/users/${user.id}/avatar` : undefined,
      isActive: user.isActive,
    };
  }
}
