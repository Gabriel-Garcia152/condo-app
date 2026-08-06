import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { MembershipStatus } from '@condo-app/shared-types';
import { PrismaService } from '../../prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  condominiumId: string | null;
}

export function extractAuthTokenFromCookie(req: Request): string | null {
  const cookies = req?.cookies as Record<string, string> | undefined;
  return cookies?.['auth-token'] ?? null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        extractAuthTokenFromCookie,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('Sessão inválida');
    }

    if (user.condominiumId) {
      const membership = await this.prisma.condominiumMembership.findUnique({
        where: {
          userId_condominiumId: {
            userId: user.id,
            condominiumId: user.condominiumId,
          },
        },
      });

      if (!membership || membership.status !== MembershipStatus.APPROVED) {
        throw new UnauthorizedException('Acesso ao condomínio revogado');
      }
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      condominiumId: user.condominiumId,
    };
  }
}
