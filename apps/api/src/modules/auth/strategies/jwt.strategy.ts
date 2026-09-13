import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { MembershipStatus } from '@condo-app/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import {
  JwtVerifierService,
  type AuthTokenPayload,
} from '../supabase/jwt-verifier.service';

export function extractAuthTokenFromCookie(req: Request): string | null {
  const cookies = req?.cookies as Record<string, string> | undefined;
  return cookies?.['auth-token'] ?? null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verifier: JwtVerifierService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        extractAuthTokenFromCookie,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKeyProvider: (
        _request: Request,
        rawJwtToken: string,
        done: (err: Error | null, secret?: string | Buffer) => void,
      ) => {
        this.verifier.getSigningKey(rawJwtToken).then(
          (key) => done(null, key),
          (err) => done(err instanceof Error ? err : new Error(String(err))),
        );
      },
      jsonWebTokenOptions: {
        audience: verifier.getAudience(),
        issuer: verifier.getIssuer(),
        algorithms: ['HS256', 'RS256', 'RS384', 'RS512'],
        clockTolerance: 30,
      },
    });
  }

  async validate(payload: AuthTokenPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        condominiumId: true,
        companyId: true,
        isActive: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Sessão inválida');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Usuário inativo ou não encontrado');
    }

    let membershipStatus: MembershipStatus | undefined;
    if (user.condominiumId) {
      const membership = await this.prisma.condominiumMembership.findUnique({
        where: {
          userId_condominiumId: {
            userId: user.id,
            condominiumId: user.condominiumId,
          },
        },
        select: { status: true },
      });
      membershipStatus = membership?.status;
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      condominiumId: user.condominiumId,
      companyId: user.companyId ?? undefined,
      isActive: user.isActive,
      membershipStatus,
    };
  }
}
