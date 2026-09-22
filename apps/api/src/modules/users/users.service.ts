import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { UserRole, MembershipStatus } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageServiceFacade } from '../storage/storage.service';
import { SUPABASE_ADMIN_CLIENT } from '../auth/supabase/supabase.constants';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserAccessDto } from './dto/update-user-access.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { FilterUsersDto } from './dto/filter-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UserProspectResponseDto } from './dto/user-prospect-response.dto';
import { isAllowedImage } from '../../common/utils/file-type.util';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SUPABASE_ADMIN_CLIENT) private readonly admin: SupabaseClient,
    private readonly storage: StorageServiceFacade,
  ) {}

  async create(dto: CreateUserDto): Promise<UserResponseDto> {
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

    // O trigger criou User (RESIDENT) + membership PENDING; aqui ajusta
    // role/companyId e aprova o vínculo (semântica do fluxo de admin).
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: data.user.id },
        data: { role: dto.role, companyId: dto.companyId ?? null },
      });

      if (dto.condominiumId) {
        await tx.condominiumMembership.update({
          where: {
            userId_condominiumId: {
              userId: data.user.id,
              condominiumId: dto.condominiumId,
            },
          },
          data: { status: MembershipStatus.APPROVED, approvedAt: new Date() },
        });
      }
    });

    return this.findOne(data.user.id);
  }

  async findAll(
    filterDto: FilterUsersDto,
    actor?: { role: UserRole; condominiumId: string | null },
  ): Promise<UserResponseDto[]> {
    const where: Record<string, unknown> = {
      ...(filterDto.role ? { role: filterDto.role } : {}),
    };

    if (actor?.role === UserRole.SYNDIC) {
      where.condominiumId = actor.condominiumId;
    } else if (filterDto.condominiumId) {
      where.condominiumId = filterDto.condominiumId;
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    return users.map((u) => this.toResponse(u));
  }

  async findOne(
    id: string,
    actor?: { role: UserRole; condominiumId: string | null },
  ): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { memberships: { orderBy: { createdAt: 'desc' } } },
    });
    if (!user) {
      throw new NotFoundException(`Usuário ${id} não encontrado`);
    }

    if (actor?.role === UserRole.SYNDIC) {
      const belongs =
        user.condominiumId === actor.condominiumId ||
        user.memberships?.some((m) => m.condominiumId === actor.condominiumId);
      if (!belongs) {
        throw new ForbiddenException(
          'Você só pode acessar usuários do seu condomínio',
        );
      }
    }

    return this.toResponse(user);
  }

  async update(id: string, dto: UpdateUserDto): Promise<UserResponseDto> {
    await this.findOne(id);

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

    const data: Partial<{
      name: string;
      email: string;
      role: UserRole;
      condominiumId: string | null;
      companyId: string | null;
    }> = {};

    if (dto.name !== undefined) data.name = dto.name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.companyId !== undefined) data.companyId = dto.companyId ?? null;
    if (dto.condominiumId !== undefined) {
      data.condominiumId = dto.condominiumId ?? null;
    }

    const updated = await this.prisma.user.update({ where: { id }, data });
    return this.toResponse(updated);
  }

  async findProspects(): Promise<UserProspectResponseDto[]> {
    const memberships = await this.prisma.condominiumMembership.findMany({
      where: { status: MembershipStatus.PENDING },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        condominium: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return memberships.map((m) => ({
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.user.role,
      condominiumId: m.condominium.id,
      condominiumName: m.condominium.name,
      requestedAt: m.createdAt,
    }));
  }

  async updateAccess(
    targetUserId: string,
    dto: UpdateUserAccessDto,
    actor: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<UserResponseDto> {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!target) {
      throw new NotFoundException(`Usuário ${targetUserId} não encontrado`);
    }

    let condominiumId = dto.condominiumId;
    if (actor.role === UserRole.SYNDIC) {
      if (!actor.condominiumId) {
        throw new ForbiddenException('Síndico sem condomínio vinculado');
      }
      condominiumId = actor.condominiumId;

      if (target.id === actor.id) {
        throw new ForbiddenException(
          'Síndico não pode alterar o próprio acesso',
        );
      }

      if (target.role === UserRole.ADMIN) {
        throw new ForbiddenException(
          'Síndico não pode alterar o acesso de administradores',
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
      await this.prisma.$transaction([
        this.prisma.condominiumMembership.update({
          where: { id: membership.id },
          data: {
            status: MembershipStatus.APPROVED,
            approvedById: actor.id,
            approvedAt: new Date(),
          },
        }),
        this.prisma.user.update({
          where: { id: targetUserId },
          data: { condominiumId },
        }),
      ]);
    } else if (dto.status === MembershipStatus.REJECTED) {
      await this.prisma.$transaction([
        this.prisma.condominiumMembership.update({
          where: { id: membership.id },
          data: {
            status: MembershipStatus.REJECTED,
            approvedById: actor.id,
            approvedAt: new Date(),
          },
        }),
        ...(target.condominiumId === condominiumId
          ? [
              this.prisma.user.update({
                where: { id: targetUserId },
                data: { condominiumId: null },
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

  async updateMe(id: string, dto: UpdateMeDto): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`Usuário ${id} não encontrado`);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { name: dto.name },
    });
    return this.toResponse(updated);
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

    const updated = await this.prisma.user.update({
      where: { id },
      data: { avatarUrl: result.url },
    });

    return this.toResponse(updated);
  }

  private toResponse(user: {
    id: string;
    name: string;
    email: string;
    role: string;
    condominiumId: string | null;
    companyId: string | null;
    avatarUrl: string | null;
    isActive: boolean;
    memberships?: Array<{ condominiumId: string; status: string }>;
  }): UserResponseDto {
    const membership = user.condominiumId
      ? user.memberships?.find((m) => m.condominiumId === user.condominiumId)
      : undefined;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
      condominiumId: user.condominiumId,
      membershipStatus: membership?.status as MembershipStatus | undefined,
      companyId: user.companyId ?? undefined,
      avatarUrl: user.avatarUrl ?? undefined,
      isActive: user.isActive,
    };
  }
}
