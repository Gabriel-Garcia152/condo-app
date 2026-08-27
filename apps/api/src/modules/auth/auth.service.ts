import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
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

    const token = this.generateToken(user);

    return {
      access_token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        condominiumId: user.condominiumId,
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

    const token = this.generateToken(user);

    return {
      access_token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        condominiumId: user.condominiumId,
        companyId: user.companyId ?? undefined,
        isActive: user.isActive,
      },
    };
  }

  private generateToken(user: {
    id: string;
    email: string;
    role: string;
    condominiumId: string;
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
