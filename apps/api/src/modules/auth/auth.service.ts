import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PrismaService } from '../prisma/prisma.service';
import { resolveUserContext } from '../../common/access/resolve-user-context';
import {
  SUPABASE_ADMIN_CLIENT,
  SUPABASE_ANON_CLIENT,
} from './supabase/supabase.constants';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { LoginDto } from '../users/dto/login.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { RegisterResultDto } from './dto/register-result.dto';

export interface AuthSessionResult {
  access_token: string;
  refresh_token: string;
  user: AuthResponseDto['user'];
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(SUPABASE_ANON_CLIENT) private readonly anon: SupabaseClient,
    @Inject(SUPABASE_ADMIN_CLIENT) private readonly admin: SupabaseClient,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private readonly logger = new Logger(AuthService.name);

  async register(dto: CreateUserDto): Promise<RegisterResultDto> {
    const userMetadata: Record<string, string> = { name: dto.name };
    if (dto.condominiumId) userMetadata.condominiumId = dto.condominiumId;
    if (dto.companyId) userMetadata.companyId = dto.companyId;

    const redirectTo = `${this.configService.get<string>(
      'WEB_APP_URL',
      'http://localhost:3001',
    )}/auth/callback`;

    const { error } = await this.anon.auth.signUp({
      email: dto.email,
      password: dto.password,
      options: { data: userMetadata, emailRedirectTo: redirectTo },
    });

    if (error) {
      if (/already (been )?registered/i.test(error.message ?? '')) {
        throw new ConflictException('Dados inválidos ou já utilizados');
      }
      this.logger.error(
        `register: erro do Supabase Auth (status ${error.status ?? 'n/a'}): ${error.message}`,
      );
      throw new BadRequestException(
        `Não foi possível criar a conta: ${error.message}`,
      );
    }

    return {
      email: dto.email,
      message: 'Verifique sua caixa de entrada para confirmar o e-mail',
    };
  }

  async resendConfirmation(email: string): Promise<{ message: string }> {
    const redirectTo = `${this.configService.get<string>(
      'WEB_APP_URL',
      'http://localhost:3001',
    )}/auth/callback`;

    const { error } = await this.anon.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: redirectTo },
    });

    if (error) {
      throw new BadRequestException(
        'Não foi possível reenviar a confirmação de e-mail',
      );
    }

    return {
      message: 'Enviamos um novo link de confirmação para o seu e-mail',
    };
  }

  async login(dto: LoginDto): Promise<AuthSessionResult> {
    const { data, error } = await this.anon.auth.signInWithPassword({
      email: dto.email,
      password: dto.password,
    });

    if (error || !data.session) {
      if (error?.message?.toLowerCase().includes('email not confirmed')) {
        throw new UnauthorizedException(
          'E-mail ainda não confirmado. Verifique sua caixa de entrada.',
        );
      }
      throw new UnauthorizedException(
        'Credenciais inválidas ou e-mail não confirmado',
      );
    }

    const user = await this.buildAuthUser(data.user.id);
    return {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user,
    };
  }

  async refresh(refreshToken: string): Promise<AuthSessionResult> {
    if (!refreshToken) {
      throw new UnauthorizedException('Sessão expirada — faça login novamente');
    }

    const { data, error } = await this.anon.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedException('Sessão expirada — faça login novamente');
    }

    const user = await this.buildAuthUser(data.user.id);
    return {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user,
    };
  }

  async logout(
    accessToken: string | null,
    refreshToken: string | null,
  ): Promise<void> {
    if (!accessToken && !refreshToken) return;

    if (accessToken) {
      try {
        const { error } = await this.admin.auth.admin.signOut(
          accessToken,
          'local',
        );
        if (!error) return;
        this.logger.warn(
          `Supabase não revogou a sessão pelo access token: ${error.message}`,
        );
      } catch (error) {
        this.logger.warn(
          `Falha ao revogar a sessão pelo access token: ${this.errorMessage(error)}`,
        );
      }
    }

    // O access token pode ter expirado, mas o refresh cookie ainda identificar
    // a sessão. Rotaciona-o e revoga a sessão local com o JWT atualizado.
    if (refreshToken) {
      try {
        const { data, error } = await this.anon.auth.refreshSession({
          refresh_token: refreshToken,
        });
        if (error || !data.session) {
          // Token expirado ou já revogado: não há sessão ativa a revogar.
          return;
        }

        const { error: revokeError } = await this.admin.auth.admin.signOut(
          data.session.access_token,
          'local',
        );
        if (revokeError) {
          this.logger.error(
            `Supabase não revogou a sessão atual: ${revokeError.message}`,
          );
        }
      } catch (error) {
        this.logger.error(
          `Falha ao revogar a sessão atual no Supabase: ${this.errorMessage(error)}`,
        );
      }
    }
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    const redirectTo = this.configService.get<string>(
      'WEB_APP_URL',
      'http://localhost:3001',
    );
    const { error } = await this.anon.auth.resetPasswordForEmail(email, {
      redirectTo: `${redirectTo}/reset-password`,
    });

    if (error) {
      throw new BadRequestException(
        'Não foi possível enviar o link de recuperação',
      );
    }

    return { message: 'Enviamos um link de recuperação para o seu e-mail' };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    // verifyOtp com type 'recovery': uso único, vinculado ao e-mail — evita
    // reset de senha arbitrário (risco #3).
    const { data, error } = await this.anon.auth.verifyOtp({
      email: dto.email,
      token: dto.token,
      type: 'recovery',
    });

    if (error || !data.user) {
      throw new UnauthorizedException('Código inválido ou expirado');
    }

    const { error: updateError } = await this.admin.auth.admin.updateUserById(
      data.user.id,
      {
        password: dto.password,
      },
    );

    if (updateError) {
      throw new BadRequestException('Não foi possível atualizar a senha');
    }

    return { message: 'Senha atualizada com sucesso' };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<AuthSessionResult> {
    const { data, error } = await this.anon.auth.verifyOtp({
      email: dto.email,
      token: dto.token,
      type: 'email',
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedException('Código inválido ou expirado');
    }

    const user = await this.buildAuthUser(data.user.id);
    return {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user,
    };
  }

  private async buildAuthUser(
    userId: string,
  ): Promise<AuthResponseDto['user']> {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: userId },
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

    if (!dbUser) {
      throw new UnauthorizedException('Conta não encontrada');
    }
    if (!dbUser.isActive) {
      throw new UnauthorizedException('Conta desativada');
    }

    const context = resolveUserContext({
      platformRole: dbUser.platformRole,
      condominiumId: dbUser.condominiumId,
      memberships: dbUser.memberships,
    });

    const membership = dbUser.companyMemberships?.[0];

    return {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: context.role,
      platformRole: dbUser.platformRole,
      condominiumId: context.condominiumId,
      membershipStatus: context.membershipStatus,
      memberships: [...context.approvedMemberships],
      companyId: membership?.company.id ?? undefined,
      companyName: membership?.company.name,
      trade: membership?.trade ?? undefined,
      ratingAvg:
        membership?.ratingAvg != null
          ? Number(membership.ratingAvg)
          : undefined,
      ratingCount: membership?.ratingCount,
      phone: dbUser.phone ?? undefined,
      avatarUrl: dbUser.avatarUrl
        ? `/api/users/${dbUser.id}/avatar`
        : undefined,
      isActive: dbUser.isActive,
    };
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
