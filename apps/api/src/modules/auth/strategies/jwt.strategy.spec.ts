import { JwtStrategy, extractAuthTokenFromCookie } from './jwt.strategy';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';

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

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
    },
  };

  it('should be defined', () => {
    const strategy = new JwtStrategy(
      mockConfig as unknown as ConfigService,
      mockPrisma as unknown as PrismaService,
    );
    expect(strategy).toBeDefined();
  });

  it('validates and returns user when user exists and is active', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      role: 'RESIDENT',
      condominiumId: 'condo-1',
      companyId: null,
      isActive: true,
    });

    const strategy = new JwtStrategy(
      mockConfig as unknown as ConfigService,
      mockPrisma as unknown as PrismaService,
    );
    const result = await strategy.validate({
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
      companyId: undefined,
      isActive: true,
    });
  });

  it('throws UnauthorizedException when user is not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const strategy = new JwtStrategy(
      mockConfig as unknown as ConfigService,
      mockPrisma as unknown as PrismaService,
    );

    await expect(
      strategy.validate({
        sub: 'user-999',
        email: 'ghost@example.com',
        role: 'RESIDENT',
        condominiumId: 'condo-1',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when user is inactive', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      role: 'RESIDENT',
      condominiumId: 'condo-1',
      companyId: null,
      isActive: false,
    });

    const strategy = new JwtStrategy(
      mockConfig as unknown as ConfigService,
      mockPrisma as unknown as PrismaService,
    );

    await expect(
      strategy.validate({
        sub: 'user-1',
        email: 'test@example.com',
        role: 'RESIDENT',
        condominiumId: 'condo-1',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
