import { JwtStrategy, extractAuthTokenFromCookie } from './jwt.strategy';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { UnauthorizedException } from '@nestjs/common';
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

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
    },
    condominiumMembership: {
      findUnique: jest.fn(),
    },
  };

  const buildStrategy = () =>
    new JwtStrategy(
      mockConfig as unknown as ConfigService,
      mockPrisma as unknown as PrismaService,
    );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(buildStrategy()).toBeDefined();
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
    mockPrisma.condominiumMembership.findUnique.mockResolvedValue({
      status: 'APPROVED',
    });

    const result = await buildStrategy().validate({
      sub: 'user-1',
      email: 'test@example.com',
      role: 'RESIDENT',
      condominiumId: 'condo-1',
    });

    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: {
        id: true,
        email: true,
        role: true,
        condominiumId: true,
        companyId: true,
        isActive: true,
      },
    });
    expect(mockPrisma.condominiumMembership.findUnique).toHaveBeenCalledWith({
      where: {
        userId_condominiumId: {
          userId: 'user-1',
          condominiumId: 'condo-1',
        },
      },
      select: { status: true },
    });
    expect(result).toEqual({
      id: 'user-1',
      email: 'test@example.com',
      role: 'RESIDENT',
      condominiumId: 'condo-1',
      companyId: undefined,
      isActive: true,
      membershipStatus: 'APPROVED',
    });
  });

  it('does not check membership when user has no condominium', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      email: 'pending@example.com',
      role: 'RESIDENT',
      condominiumId: null,
      companyId: null,
      isActive: true,
    });

    const result = await buildStrategy().validate({
      sub: 'user-2',
      email: 'pending@example.com',
      role: 'RESIDENT',
      condominiumId: null,
    });

    expect(mockPrisma.condominiumMembership.findUnique).not.toHaveBeenCalled();
    expect(result.condominiumId).toBeNull();
  });

  it('throws UnauthorizedException when user does not exist', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(
      buildStrategy().validate({
        sub: 'user-1',
        email: 'test@example.com',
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

    await expect(
      buildStrategy().validate({
        sub: 'user-1',
        email: 'test@example.com',
        role: 'RESIDENT',
        condominiumId: 'condo-1',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('does not block a user whose membership is not APPROVED', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      role: 'RESIDENT',
      condominiumId: 'condo-1',
      companyId: null,
      isActive: true,
    });
    mockPrisma.condominiumMembership.findUnique.mockResolvedValue({
      status: 'REJECTED',
    });

    const result = await buildStrategy().validate({
      sub: 'user-1',
      email: 'test@example.com',
      role: 'RESIDENT',
      condominiumId: 'condo-1',
    });

    expect(result.membershipStatus).toBe('REJECTED');
  });
});
