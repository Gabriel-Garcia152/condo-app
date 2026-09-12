import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole, MembershipStatus } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../password/password.service';
import { StorageServiceFacade } from '../storage/storage.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserAccessDto } from './dto/update-user-access.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { FilterUsersDto } from './dto/filter-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { isAllowedImage } from '../../common/utils/file-type.util';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly storage: StorageServiceFacade,
  ) {}

  async create(dto: CreateUserDto): Promise<UserResponseDto> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Dados inválidos ou já utilizados');
    }

    const passwordHash = await this.passwordService.hash(dto.password);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash,
          role: dto.role,
          condominiumId: dto.condominiumId ?? null,
          companyId: dto.companyId ?? null,
        },
      });

      if (dto.condominiumId) {
        await tx.condominiumMembership.create({
          data: {
            userId: created.id,
            condominiumId: dto.condominiumId,
            status: MembershipStatus.APPROVED,
          },
        });
      }

      return created;
    });

    return this.toResponse(user);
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

    const data: Record<string, unknown> = { ...dto };

    if (dto.password) {
      data.passwordHash = await this.passwordService.hash(dto.password);
      delete data.password;
    }

    const updated = await this.prisma.user.update({ where: { id }, data });
    return this.toResponse(updated);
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
