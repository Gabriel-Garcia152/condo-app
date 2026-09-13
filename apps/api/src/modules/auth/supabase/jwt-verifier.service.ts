import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import JwksRsa from 'jwks-rsa';
import jwt from 'jsonwebtoken';

const ACCESS_TOKEN_AUDIENCE = 'authenticated';
const ACCEPTED_ALGORITHMS = ['HS256', 'RS256', 'RS384', 'RS512'] as const;

export interface AuthTokenPayload {
  sub: string;
  email: string;
  aud?: string | string[];
  iss?: string;
  exp?: number;
  iat?: number;
  [key: string]: unknown;
}

/**
 * Validates Supabase access tokens: RS256 via JWKS (endpoint /auth/v1/.well-known/jwks.json)
 * with fallback HS256 using SUPABASE_JWT_SECRET (projetos que emitem HMAC).
 */
@Injectable()
export class JwtVerifierService {
  private readonly issuer: string;
  private readonly secret: string;
  private readonly jwksClient: JwksRsa.JwksClient;

  constructor(configService: ConfigService) {
    const url = configService
      .getOrThrow<string>('SUPABASE_URL')
      .replace(/\/+$/, '');
    this.issuer = `${url}/auth/v1`;
    this.secret = configService.getOrThrow<string>('SUPABASE_JWT_SECRET');
    this.jwksClient = new JwksRsa.JwksClient({
      jwksUri: `${url}/auth/v1/.well-known/jwks.json`,
      cache: true,
      cacheMaxAge: 10 * 60 * 1000,
      rateLimit: true,
      jwksRequestsPerMinute: 60,
      timeout: 5000,
    });
  }

  getIssuer(): string {
    return this.issuer;
  }

  getAudience(): string {
    return ACCESS_TOKEN_AUDIENCE;
  }

  /**
   * Resolve a chave de assinatura para o passport-jwt re-verificar o token.
   * HS256 → SUPABASE_JWT_SECRET; RS256/ED25519 → chave pública do JWKS pelo `kid`.
   */
  getSigningKey(rawToken: string): Promise<string> {
    return new Promise((resolve, reject) => {
      let header: { alg?: string; kid?: string } | null = null;
      try {
        const decoded = jwt.decode(rawToken, { complete: true });
        header =
          (decoded as { header?: { alg?: string; kid?: string } } | null)
            ?.header ?? null;
      } catch {
        reject(new Error('Token malformado'));
        return;
      }

      if (!header?.alg) {
        reject(new Error('Token sem algoritmo de assinatura'));
        return;
      }

      if (header.alg === 'HS256') {
        resolve(this.secret);
        return;
      }

      this.jwksClient.getSigningKey(header.kid, (err, key) => {
        if (err || !key) {
          reject(err ?? new Error('Chave de assinatura não encontrada'));
          return;
        }
        resolve(key.getPublicKey());
      });
    });
  }

  /**
   * Valida apenas a assinatura + claims (aud/iss/exp). Não consulta o banco —
   * usado pelo middleware de /uploads e rotas que não precisam do round-trip.
   */
  verify(rawToken: string): Promise<AuthTokenPayload> {
    return new Promise((resolve, reject) => {
      this.getSigningKey(rawToken).then(
        (signingKey) => {
          const options: jwt.VerifyOptions = {
            audience: ACCESS_TOKEN_AUDIENCE,
            issuer: this.issuer,
            algorithms: [...ACCEPTED_ALGORITHMS],
            clockTolerance: 30,
          };
          jwt.verify(rawToken, signingKey, options, (err, payload) => {
            if (err || !payload || typeof payload === 'string') {
              reject(new UnauthorizedException('Token inválido ou expirado'));
              return;
            }
            resolve(payload as AuthTokenPayload);
          });
        },
        () => reject(new UnauthorizedException('Token inválido ou expirado')),
      );
    });
  }
}
