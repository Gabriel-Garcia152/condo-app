import { JwtStrategy, extractAuthTokenFromCookie } from './jwt.strategy';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

describe('extractAuthTokenFromCookie', () => {
  it('returns the token from the auth-token cookie', () => {
    const req = {
      cookies: { 'auth-token': 'jwt-token' },
    } as unknown as Request;
    expect(extractAuthTokenFromCookie(req)).toBe('jwt-token');
  });

  it('returns null when there is no cookie', () => {
    const req = {} as unknown as Request;
    expect(extractAuthTokenFromCookie(req)).toBeNull();
  });

  it('returns null when request is undefined', () => {
    expect(
      extractAuthTokenFromCookie(undefined as unknown as Request),
    ).toBeNull();
  });
});

describe('JwtStrategy', () => {
  const mockConfig = {
    getOrThrow: jest
      .fn()
      .mockReturnValue('a-very-secret-key-with-at-least-32-chars'),
  };

  it('should be defined', () => {
    const strategy = new JwtStrategy(mockConfig as unknown as ConfigService);
    expect(strategy).toBeDefined();
  });

  it('maps the JWT payload to the authenticated user', () => {
    const strategy = new JwtStrategy(mockConfig as unknown as ConfigService);
    const result = strategy.validate({
      sub: 'user-1',
      email: 'test@example.com',
      role: 'RESIDENT',
      condominiumId: 'condo-1',
    });

    expect(result).toEqual({
      id: 'user-1',
      email: 'test@example.com',
      role: 'RESIDENT',
      condominiumId: 'condo-1',
    });
  });
});
