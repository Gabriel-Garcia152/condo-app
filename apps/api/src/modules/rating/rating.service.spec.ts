import { Test, TestingModule } from '@nestjs/testing';
import { RatingService } from './rating.service';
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
  RequestStatus,
  ServiceArea,
} from '@condo-app/shared-types';

type RatingPrismaMock = {
  request: { findUnique: jest.Mock };
  rating: {
    create: jest.Mock;
    findUnique: jest.Mock;
    aggregate: jest.Mock;
  };
  companyMembership: { updateMany: jest.Mock };
  condominiumRestriction: { findMany: jest.Mock };
  $transaction: jest.Mock<
    Promise<unknown>,
    [((tx: RatingPrismaMock) => Promise<unknown>) | Array<Promise<unknown>>]
  >;
};

const mockPrismaService: RatingPrismaMock = {
  request: { findUnique: jest.fn() },
  rating: {
    create: jest.fn(),
    findUnique: jest.fn(),
    aggregate: jest.fn(),
  },
  companyMembership: { updateMany: jest.fn() },
  condominiumRestriction: { findMany: jest.fn() },
  $transaction: jest.fn((arg) =>
    typeof arg === 'function' ? arg(mockPrismaService) : Promise.all(arg),
  ),
};

const mockRequestCompleted = {
  id: 'req1',
  requesterId: 'user1',
  condominiumId: 'condo1',
  area: ServiceArea.HYDRAULIC,
  status: RequestStatus.COMPLETED,
  assignedWorkerId: 'worker1',
};

const mockCreatedRating = {
  id: 'rating1',
  score: 5,
  comment: 'Serviço excelente e pontual',
  createdAt: new Date(),
  requestId: 'req1',
  workerId: 'worker1',
  authorId: 'user1',
  authorRole: CondominiumRole.RESIDENT,
  worker: { name: 'Prestador X' },
};

const syndicUser = {
  id: 'syndic1',
  role: CondominiumRole.SYNDIC,
  condominiumId: 'condo1',
  membershipStatus: MembershipStatus.APPROVED,
};
const residentUser = {
  id: 'user1',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
  membershipStatus: MembershipStatus.APPROVED,
};
const otherResident = {
  id: 'user2',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
  membershipStatus: MembershipStatus.APPROVED,
};
const workerUser = {
  id: 'worker1',
  role: GlobalRole.WORKER,
  condominiumId: null,
  companyId: 'comp1',
  trade: ServiceArea.HYDRAULIC,
};

describe('RatingService', () => {
  let service: RatingService;
  let prisma: RatingPrismaMock;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrismaService.request.findUnique.mockResolvedValue(
      mockRequestCompleted,
    );
    mockPrismaService.condominiumRestriction.findMany.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RatingService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<RatingService>(RatingService);
    prisma = module.get<PrismaService>(
      PrismaService,
    ) as unknown as RatingPrismaMock;
  });

  describe('rate', () => {
    it('should throw NotFoundException for an unknown request', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(
        service.rate('nope', { score: 5 }, residentUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should require the request to be COMPLETED', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequestCompleted,
        status: RequestStatus.IN_PROGRESS,
      });

      await expect(
        service.rate('req1', { score: 5 }, residentUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('should forbid a worker from rating', async () => {
      await expect(
        service.rate('req1', { score: 5 }, workerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid a resident who did not open the request from rating', async () => {
      prisma.rating.create.mockResolvedValue(null);

      await expect(
        service.rate('req1', { score: 5 }, otherResident),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject a completed request without an assigned worker', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequestCompleted,
        assignedWorkerId: null,
      });

      await expect(
        service.rate('req1', { score: 5 }, residentUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('should let the resident who requested rate and refresh the company rating', async () => {
      prisma.rating.create.mockResolvedValue(mockCreatedRating);
      prisma.rating.aggregate.mockResolvedValue({
        _avg: { score: 4.5 },
        _count: { _all: 7 },
      });
      prisma.companyMembership.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.rate(
        'req1',
        { score: 5, comment: 'Serviço excelente e pontual' },
        residentUser,
      );

      expect(prisma.rating.create).toHaveBeenCalledWith({
        data: {
          score: 5,
          comment: 'Serviço excelente e pontual',
          requestId: 'req1',
          workerId: 'worker1',
          authorId: 'user1',
          authorRole: CondominiumRole.RESIDENT,
        },
        include: { worker: { select: { name: true } } },
      });
      // Decisão 6 (Q2): média/contagem recalculadas na CompanyMembership.
      expect(prisma.companyMembership.updateMany).toHaveBeenCalledWith({
        where: { userId: 'worker1' },
        data: { ratingAvg: 4.5, ratingCount: 7 },
      });
      expect(result.score).toEqual(5);
      expect(result.workerName).toEqual('Prestador X');
      expect(result.authorRole).toEqual(CondominiumRole.RESIDENT);
    });

    it('should let the syndic rate on behalf of the condominium', async () => {
      prisma.rating.create.mockResolvedValue({
        ...mockCreatedRating,
        authorId: 'syndic1',
        authorRole: CondominiumRole.SYNDIC,
      });
      prisma.rating.aggregate.mockResolvedValue({
        _avg: { score: 5 },
        _count: { _all: 1 },
      });
      prisma.companyMembership.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.rate('req1', { score: 5 }, syndicUser);

      expect(result.authorRole).toEqual(CondominiumRole.SYNDIC);
    });

    it('should translate the unique-request race into a ConflictException', async () => {
      const p2002 = Object.assign(new Error('unique constraint'), {
        code: 'P2002',
      });
      prisma.rating.create.mockRejectedValue(p2002);

      await expect(
        service.rate('req1', { score: 5 }, residentUser),
      ).rejects.toThrow(ConflictException);
    });

    it('should rethrow unexpected errors from the rating creation', async () => {
      prisma.rating.create.mockRejectedValue(new Error('database unavailable'));

      await expect(
        service.rate('req1', { score: 5 }, residentUser),
      ).rejects.toThrow('database unavailable');
    });

    it('should reset the company rating when the aggregate has no score', async () => {
      prisma.rating.create.mockResolvedValue(mockCreatedRating);
      prisma.rating.aggregate.mockResolvedValue({
        _avg: { score: null },
        _count: { _all: 0 },
      });
      prisma.companyMembership.updateMany.mockResolvedValue({ count: 1 });

      await service.rate('req1', { score: 5 }, residentUser);

      expect(prisma.companyMembership.updateMany).toHaveBeenCalledWith({
        where: { userId: 'worker1' },
        data: { ratingAvg: 0, ratingCount: 0 },
      });
    });
  });

  describe('findByRequest', () => {
    it('should throw NotFoundException for an unknown request', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(service.findByRequest('nope', residentUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should forbid a worker who is not the assigned one from reading (Q2)', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequestCompleted,
        assignedWorkerId: 'worker2',
      });

      await expect(service.findByRequest('req1', workerUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should return null when there is no rating yet', async () => {
      prisma.rating.findUnique.mockResolvedValue(null);

      const result = await service.findByRequest('req1', residentUser);

      expect(result).toBeNull();
      expect(prisma.rating.findUnique).toHaveBeenCalledWith({
        where: { requestId: 'req1' },
        include: { worker: { select: { name: true } } },
      });
    });

    it('should let the requester, the syndic or the assigned worker see the rating', async () => {
      prisma.rating.findUnique.mockResolvedValue(mockCreatedRating);

      const requester = await service.findByRequest('req1', residentUser);
      const syndic = await service.findByRequest('req1', syndicUser);
      const worker = await service.findByRequest('req1', workerUser);

      expect(requester?.id).toEqual('rating1');
      expect(syndic?.id).toEqual('rating1');
      expect(worker?.id).toEqual('rating1');
      expect(worker?.workerName).toEqual('Prestador X');
    });
  });
});
