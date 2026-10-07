jest.mock('jwks-rsa', () => ({
  default: { JwksClient: jest.fn() },
}));

import { JwtStrategy, extractAuthTokenFromCookie } from './jwt.strategy';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtVerifierService } from '../supabase/jwt-verifier.service';
import { UnauthorizedException } from '@nestjs/common';
import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
  ServiceArea,
} from '@condo-app/shared-types';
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
  const mockVerifier = {
    getIssuer: jest.fn().mockReturnValue('http://localhost:54321/auth/v1'),
    getAudience: jest.fn().mockReturnValue('authenticated'),
    getSigningKey: jest.fn().mockResolvedValue('signing-key'),
  };

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
    },
  };

  const buildStrategy = () =>
    new JwtStrategy(
      mockPrisma as unknown as PrismaService,
      mockVerifier as unknown as JwtVerifierService,
    );

  const payload = {
    sub: 'user-1',
    email: 'test@example.com',
  };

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
      platformRole: null,
      condominiumId: 'condo-1',
      isActive: true,
      companyMemberships: [],
      memberships: [
        {
          condominiumId: 'condo-1',
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.SYNDIC,
          condominium: { name: 'Condomínio A' },
        },
      ],
    });

    const result = await buildStrategy().validate(payload);

    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'user-1' },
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
    expect(result).toEqual({
      id: 'user-1',
      email: 'test@example.com',
      role: CondominiumRole.SYNDIC,
      platformRole: null,
      condominiumId: 'condo-1',
      companyId: undefined,
      trade: null,
      isActive: true,
      membershipStatus: MembershipStatus.APPROVED,
      memberships: [
        {
          condominiumId: 'condo-1',
          condominiumName: 'Condomínio A',
          role: CondominiumRole.SYNDIC,
          status: MembershipStatus.APPROVED,
        },
      ],
    });
  });

  it('lets platformRole win over the active membership role', async () => {
    // Regressão do blocker: um admin de plataforma não pode ser rebaixado a
    // RESIDENT/SYNDIC por ter vínculo em um condomínio.
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'admin@example.com',
      platformRole: GlobalRole.PLATFORM_ADMIN,
      condominiumId: 'condo-1',
      isActive: true,
      companyMemberships: [],
      memberships: [
        {
          condominiumId: 'condo-1',
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.RESIDENT,
          condominium: { name: 'Condomínio A' },
        },
      ],
    });

    const result = await buildStrategy().validate(payload);

    expect(result.role).toEqual(GlobalRole.PLATFORM_ADMIN);
    expect(result.platformRole).toEqual(GlobalRole.PLATFORM_ADMIN);
  });

  it('resolves a WORKER as a global role with no condominium scope', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'worker@example.com',
      platformRole: GlobalRole.WORKER,
      condominiumId: null,
      isActive: true,
      memberships: [],
      companyMemberships: [
        {
          companyId: 'company-1',
          company: { id: 'company-1', name: 'Construtora X' },
          trade: ServiceArea.HYDRAULIC,
        },
      ],
    });

    const result = await buildStrategy().validate(payload);

    expect(result.role).toEqual(GlobalRole.WORKER);
    expect(result.condominiumId).toBeNull();
    // WORKER_FLOW: o vínculo de empresa alimenta o contexto de cotação.
    expect(result.companyId).toEqual('company-1');
    expect(result.trade).toEqual(ServiceArea.HYDRAULIC);
  });

  it('exposes every approved membership so the client can switch', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      platformRole: null,
      condominiumId: 'condo-2',
      isActive: true,
      companyMemberships: [],
      memberships: [
        {
          condominiumId: 'condo-1',
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.SYNDIC,
          condominium: { name: 'Condomínio A' },
        },
        {
          condominiumId: 'condo-2',
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.RESIDENT,
          condominium: { name: 'Condomínio B' },
        },
        {
          condominiumId: 'condo-3',
          status: MembershipStatus.PENDING,
          role: CondominiumRole.RESIDENT,
          condominium: { name: 'Condomínio C' },
        },
      ],
    });

    const result = await buildStrategy().validate(payload);

    // PENDING fica de fora: não dá para trocar para onde não foi aprovado.
    expect(result.memberships).toEqual([
      {
        condominiumId: 'condo-1',
        condominiumName: 'Condomínio A',
        role: CondominiumRole.SYNDIC,
        status: MembershipStatus.APPROVED,
      },
      {
        condominiumId: 'condo-2',
        condominiumName: 'Condomínio B',
        role: CondominiumRole.RESIDENT,
        status: MembershipStatus.APPROVED,
      },
    ]);
    expect(result.role).toEqual(CondominiumRole.RESIDENT);
  });

  it('nulls a dangling active condominium pointer', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      platformRole: null,
      condominiumId: 'condo-deleted',
      isActive: true,
      companyMemberships: [],
      memberships: [],
    });

    const result = await buildStrategy().validate(payload);

    expect(result.condominiumId).toBeNull();
    expect(result.membershipStatus).toBeUndefined();
    expect(result.role).toEqual(CondominiumRole.RESIDENT);
  });

  it('throws UnauthorizedException when user does not exist', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(buildStrategy().validate(payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when user is inactive', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      platformRole: null,
      condominiumId: 'condo-1',
      isActive: false,
      companyMemberships: [],
      memberships: [],
    });

    await expect(buildStrategy().validate(payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('does not block a user whose membership is not APPROVED', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      platformRole: null,
      condominiumId: 'condo-1',
      isActive: true,
      companyMemberships: [],
      memberships: [
        {
          condominiumId: 'condo-1',
          status: MembershipStatus.REJECTED,
          role: CondominiumRole.RESIDENT,
          condominium: { name: 'Condomínio A' },
        },
      ],
    });

    const result = await buildStrategy().validate(payload);

    expect(result.membershipStatus).toEqual(MembershipStatus.REJECTED);
  });
});
