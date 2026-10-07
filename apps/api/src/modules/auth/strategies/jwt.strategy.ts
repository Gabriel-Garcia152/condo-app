import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveUserContext } from '../../../common/access/resolve-user-context';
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
        platformRole: true,
        condominiumId: true,
        isActive: true,
        companyMemberships: {
          select: {
            trade: true,
            companyId: true,
            company: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
        memberships: {
          select: {
            condominiumId: true,
            status: true,
            role: true,
            condominium: { select: { name: true } },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Sessão inválida');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Usuário inativo ou não encontrado');
    }

    const context = resolveUserContext({
      platformRole: user.platformRole,
      condominiumId: user.condominiumId,
      memberships: user.memberships,
    });

    // Vínculo de empresa ativo (prestador). `trade` alimenta o escopo de
    // cotação; `companyId` alimenta o bloqueio por empresa no condomínio.
    const membership = user.companyMemberships?.[0];

    return {
      id: user.id,
      email: user.email,
      role: context.role,
      platformRole: user.platformRole,
      condominiumId: context.condominiumId,
      companyId: membership?.companyId ?? undefined,
      trade: membership?.trade ?? null,
      isActive: user.isActive,
      membershipStatus: context.membershipStatus,
      memberships: context.approvedMemberships,
    };
  }
}
