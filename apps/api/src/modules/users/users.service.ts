import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { UserRole } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../password/password.service';
import { StorageServiceFacade } from '../storage/storage.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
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

    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        passwordHash,
        role: dto.role,
        condominiumId: dto.condominiumId,
        companyId: dto.companyId ?? null,
      },
    });

    return this.toResponse(user);
  }

  async findAll(filterDto: FilterUsersDto): Promise<UserResponseDto[]> {
    const users = await this.prisma.user.findMany({
      where: {
        ...(filterDto.role ? { role: filterDto.role } : {}),
        ...(filterDto.condominiumId
          ? { condominiumId: filterDto.condominiumId }
          : {}),
      },
      orderBy: { name: 'asc' },
    });

    return users.map((u) => this.toResponse(u));
  }

  async findOne(id: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`Usuário ${id} não encontrado`);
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
    condominiumId: string;
    companyId: string | null;
    avatarUrl: string | null;
    isActive: boolean;
  }): UserResponseDto {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
      condominiumId: user.condominiumId,
      companyId: user.companyId ?? undefined,
      avatarUrl: user.avatarUrl ?? undefined,
      isActive: user.isActive,
    };
  }
}
