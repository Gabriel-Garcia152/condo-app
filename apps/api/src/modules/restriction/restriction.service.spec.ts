import { Test, TestingModule } from '@nestjs/testing';
import { RestrictionService } from './restriction.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
} from '@condo-app/shared-types';

type RestrictionPrismaMock = {
  condominiumRestriction: {
    findMany: jest.Mock;
    findFirst: jest.Mock;
    create: jest.Mock;
    delete: jest.Mock;
  };
  company: { findUnique: jest.Mock; findMany: jest.Mock };
  user: { findUnique: jest.Mock; findMany: jest.Mock };
  companyMembership: { findFirst: jest.Mock };
};

const mockPrismaService: RestrictionPrismaMock = {
  condominiumRestriction: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  company: { findUnique: jest.fn(), findMany: jest.fn() },
  user: { findUnique: jest.fn(), findMany: jest.fn() },
  companyMembership: { findFirst: jest.fn() },
};

const mockRestriction = {
  id: 'rest1',
  condominiumId: 'condo1',
  companyId: 'comp1',
  workerId: null,
  company: { name: 'Empresa X' },
  worker: null,
  reason: 'Relatos de atraso no último serviço',
  createdAt: new Date(),
};

const adminUser = {
  id: 'admin1',
  role: GlobalRole.PLATFORM_ADMIN,
  condominiumId: 'condo1',
};
const syndicUser = {
  id: 'syndic1',
  role: CondominiumRole.SYNDIC,
  condominiumId: 'condo1',
  membershipStatus: MembershipStatus.APPROVED,
};
const otherSyndic = {
  id: 'syndic2',
  role: CondominiumRole.SYNDIC,
  condominiumId: 'condo2',
  membershipStatus: MembershipStatus.APPROVED,
};
const residentUser = {
  id: 'user1',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
  membershipStatus: MembershipStatus.APPROVED,
};
const unapprovedResident = {
  id: 'user3',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
  membershipStatus: MembershipStatus.PENDING,
};

describe('RestrictionService', () => {
  let service: RestrictionService;
  let prisma: RestrictionPrismaMock;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RestrictionService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<RestrictionService>(RestrictionService);
    prisma = module.get<PrismaService>(
      PrismaService,
    ) as unknown as RestrictionPrismaMock;
  });

  describe('findByCondominium', () => {
    it('should list the restrictions of the condominium for its syndic', async () => {
      prisma.condominiumRestriction.findMany.mockResolvedValue([
        mockRestriction,
      ]);

      const result = await service.findByCondominium('condo1', syndicUser);

      expect(prisma.condominiumRestriction.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1' },
        include: {
          company: { select: { name: true } },
          worker: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      expect(result[0]).toMatchObject({
        id: 'rest1',
        companyId: 'comp1',
        companyName: 'Empresa X',
        workerName: undefined,
        reason: 'Relatos de atraso no último serviço',
      });
    });

    it('should allow a platform admin', async () => {
      prisma.condominiumRestriction.findMany.mockResolvedValue([]);

      await expect(
        service.findByCondominium('condo1', adminUser),
      ).resolves.toEqual([]);
    });

    it('should forbid a syndic from another condominium', async () => {
      await expect(
        service.findByCondominium('condo1', otherSyndic),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid an approved resident', async () => {
      await expect(
        service.findByCondominium('condo1', residentUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid a resident without an approved membership', async () => {
      await expect(
        service.findByCondominium('condo1', unapprovedResident),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findTargets', () => {
    const workerRow = {
      id: 'worker1',
      name: 'Prestador X',
      phone: '11999990000',
      companyMemberships: [
        {
          trade: 'HYDRAULIC',
          ratingAvg: { toString: () => '4.5' },
          ratingCount: 7,
          company: { id: 'comp1', name: 'Alfa Manutenção' },
        },
      ],
    };

    it('should list workers with budgets and their companies for its syndic', async () => {
      prisma.user.findMany.mockResolvedValue([workerRow]);
      prisma.company.findMany.mockResolvedValue([
        { id: 'comp1', name: 'Alfa Manutenção' },
      ]);

      const result = await service.findTargets('condo1', syndicUser);

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {
          platformRole: GlobalRole.WORKER,
          budgets: { some: { request: { condominiumId: 'condo1' } } },
        },
        select: expect.anything() as unknown,
        orderBy: { name: 'asc' },
      });
      expect(result.workers[0]).toMatchObject({
        id: 'worker1',
        name: 'Prestador X',
        phone: '11999990000',
        trade: 'HYDRAULIC',
        ratingAvg: 4.5,
        ratingCount: 7,
        companyId: 'comp1',
        companyName: 'Alfa Manutenção',
      });
      expect(result.companies).toEqual([
        { id: 'comp1', name: 'Alfa Manutenção' },
      ]);
    });

    it('should allow a platform admin', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      prisma.company.findMany.mockResolvedValue([]);

      await expect(service.findTargets('condo1', adminUser)).resolves.toEqual({
        workers: [],
        companies: [],
      });
    });

    it('should forbid a syndic from another condominium', async () => {
      await expect(service.findTargets('condo1', otherSyndic)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('create', () => {
    it('should require exactly one target (XOR worker/company)', async () => {
      await expect(
        service.create(
          'condo1',
          { companyId: 'comp1', workerId: 'worker1' },
          syndicUser,
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(service.create('condo1', {}, syndicUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException for an unknown company', async () => {
      prisma.company.findUnique.mockResolvedValue(null);

      await expect(
        service.create('condo1', { companyId: 'nope' }, syndicUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException for an unknown worker', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.create('condo1', { workerId: 'nope' }, syndicUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should refuse to block a worker with no active company bind', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'worker1' });
      prisma.companyMembership.findFirst.mockResolvedValue(null);

      await expect(
        service.create('condo1', { workerId: 'worker1' }, syndicUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('should refuse a duplicate block for the same target', async () => {
      prisma.company.findUnique.mockResolvedValue({ id: 'comp1' });
      prisma.condominiumRestriction.findFirst.mockResolvedValue({
        id: 'rest9',
      });

      await expect(
        service.create('condo1', { companyId: 'comp1' }, syndicUser),
      ).rejects.toThrow(ConflictException);
    });

    it('should block a company (workerId stays null)', async () => {
      prisma.company.findUnique.mockResolvedValue({ id: 'comp1' });
      prisma.condominiumRestriction.findFirst.mockResolvedValue(null);
      prisma.condominiumRestriction.create.mockResolvedValue(mockRestriction);

      const result = await service.create(
        'condo1',
        { companyId: 'comp1', reason: 'Relatos de atraso no último serviço' },
        syndicUser,
      );

      expect(prisma.condominiumRestriction.create).toHaveBeenCalledWith({
        data: {
          condominiumId: 'condo1',
          companyId: 'comp1',
          workerId: null,
          reason: 'Relatos de atraso no último serviço',
          addedById: 'syndic1',
        },
        include: expect.anything() as unknown,
      });
      expect(result.companyId).toEqual('comp1');
      expect(result.companyName).toEqual('Empresa X');
    });

    it('should block a worker (companyId stays null)', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'worker1' });
      prisma.companyMembership.findFirst.mockResolvedValue({ id: 'cm1' });
      prisma.condominiumRestriction.findFirst.mockResolvedValue(null);
      prisma.condominiumRestriction.create.mockResolvedValue({
        ...mockRestriction,
        companyId: null,
        workerId: 'worker1',
        company: null,
        worker: { name: 'Prestador X' },
      });

      const result = await service.create(
        'condo1',
        { workerId: 'worker1' },
        syndicUser,
      );

      expect(prisma.condominiumRestriction.create).toHaveBeenCalledWith({
        data: {
          condominiumId: 'condo1',
          companyId: null,
          workerId: 'worker1',
          reason: null,
          addedById: 'syndic1',
        },
        include: expect.anything() as unknown,
      });
      expect(result.workerId).toEqual('worker1');
      expect(result.workerName).toEqual('Prestador X');
    });
  });

  describe('remove', () => {
    it('should throw NotFoundException for an unknown restriction', async () => {
      prisma.condominiumRestriction.findFirst.mockResolvedValue(null);

      await expect(
        service.remove('condo1', 'nope', syndicUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should delete the restriction of its own condominium', async () => {
      prisma.condominiumRestriction.findFirst.mockResolvedValue({
        id: 'rest1',
      });
      prisma.condominiumRestriction.delete.mockResolvedValue({});

      await service.remove('condo1', 'rest1', syndicUser);

      expect(prisma.condominiumRestriction.findFirst).toHaveBeenCalledWith({
        where: { id: 'rest1', condominiumId: 'condo1' },
        select: { id: true },
      });
      expect(prisma.condominiumRestriction.delete).toHaveBeenCalledWith({
        where: { id: 'rest1' },
      });
    });

    it('should forbid a syndic removing a block of another condominium', async () => {
      await expect(
        service.remove('condo2', 'rest1', syndicUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
