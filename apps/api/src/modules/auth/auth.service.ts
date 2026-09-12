import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { MembershipStatus, UserRole } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../password/password.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { LoginDto } from '../users/dto/login.dto';
import { AuthResponseDto } from './dto/auth-response.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly passwordService: PasswordService,
  ) {}

  async register(dto: CreateUserDto): Promise<AuthResponseDto> {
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
          role: UserRole.RESIDENT,
          condominiumId: dto.condominiumId ?? null,
          companyId: null,
        },
      });

      if (dto.condominiumId) {
        await tx.condominiumMembership.create({
          data: {
            userId: created.id,
            condominiumId: dto.condominiumId,
            status: MembershipStatus.PENDING,
          },
        });
      }

      return created;
    });

    const token = this.generateToken(user);

    return {
      access_token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        condominiumId: user.condominiumId,
        membershipStatus: dto.condominiumId
          ? MembershipStatus.PENDING
          : undefined,
        companyId: user.companyId ?? undefined,
        isActive: user.isActive,
      },
    };
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Conta desativada');
    }

    const passwordMatch = await this.passwordService.compare(
      dto.password,
      user.passwordHash,
    );

    if (!passwordMatch) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const membership = user.condominiumId
      ? await this.prisma.condominiumMembership.findUnique({
          where: {
            userId_condominiumId: {
              userId: user.id,
              condominiumId: user.condominiumId,
            },
          },
        })
      : null;

    const token = this.generateToken(user);

    return {
      access_token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        condominiumId: user.condominiumId,
        membershipStatus: membership?.status,
        companyId: user.companyId ?? undefined,
        isActive: user.isActive,
      },
    };
  }

  private generateToken(user: {
    id: string;
    email: string;
    role: string;
    condominiumId: string | null;
    companyId?: string | null;
    isActive?: boolean;
  }): string {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      condominiumId: user.condominiumId,
      companyId: user.companyId ?? null,
      isActive: user.isActive ?? true,
    };
    return this.jwtService.sign(payload);
  }
}
