import { Test, TestingModule } from '@nestjs/testing';
import { BudgetService } from './budget.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  BudgetStatus,
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
  RequestStatus,
  ServiceArea,
} from '@condo-app/shared-types';

type BudgetPrismaMock = {
  request: { findUnique: jest.Mock; update: jest.Mock };
  budget: {
    create: jest.Mock;
    findMany: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    delete: jest.Mock;
  };
  condominiumRestriction: { findMany: jest.Mock };
  $transaction: jest.Mock<
    Promise<unknown>,
    [((tx: BudgetPrismaMock) => Promise<unknown>) | Array<Promise<unknown>>]
  >;
};

const mockPrismaService: BudgetPrismaMock = {
  request: { findUnique: jest.fn(), update: jest.fn() },
  budget: {
    create: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
  },
  condominiumRestriction: { findMany: jest.fn() },
  $transaction: jest.fn((arg) =>
    typeof arg === 'function' ? arg(mockPrismaService) : Promise.all(arg),
  ),
};

const mockRequest = {
  id: 'req1',
  requesterId: 'user1',
  condominiumId: 'condo1',
  area: ServiceArea.HYDRAULIC,
  status: RequestStatus.PENDING,
  assignedWorkerId: null,
};

const mockRequestBudgeting = {
  ...mockRequest,
  status: RequestStatus.BUDGETING,
};

const mockRequestElectrical = {
  ...mockRequest,
  area: ServiceArea.ELECTRICAL,
};

const mockCreatedBudget = {
  id: 'budget1',
  price: 450,
  estimatedDays: 3,
  startDate: new Date('2026-11-01'),
  description: 'Mão de obra + material básico',
  status: BudgetStatus.SUBMITTED,
  createdAt: new Date(),
  requestId: 'req1',
  workerId: 'worker1',
  worker: {
    id: 'worker1',
    name: 'Prestador X',
    phone: '11999990000',
    companyMemberships: [
      {
        trade: ServiceArea.HYDRAULIC,
        ratingAvg: 4.5,
        ratingCount: 7,
        company: { id: 'comp1', name: 'Alfa Manutenção' },
      },
    ],
  },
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
const workerUser = {
  id: 'worker1',
  role: GlobalRole.WORKER,
  condominiumId: null,
  companyId: 'comp1',
  trade: ServiceArea.HYDRAULIC,
};
const otherWorker = {
  id: 'worker2',
  role: GlobalRole.WORKER,
  condominiumId: null,
  companyId: 'comp2',
  trade: ServiceArea.HYDRAULIC,
};

describe('BudgetService', () => {
  let service: BudgetService;
  let prisma: BudgetPrismaMock;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrismaService.request.findUnique.mockResolvedValue(mockRequest);
    mockPrismaService.condominiumRestriction.findMany.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BudgetService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<BudgetService>(BudgetService);
    prisma = module.get<PrismaService>(
      PrismaService,
    ) as unknown as BudgetPrismaMock;
  });

  describe('create', () => {
    it('should forbid non-workers from quoting', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);

      await expect(
        service.create(
          'req1',
          { price: 450, estimatedDays: 3, description: 'x' },
          residentUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException for an unknown request', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(
        service.create(
          'nope',
          { price: 450, estimatedDays: 3, description: 'x' },
          workerUser,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject a request whose area does not match the worker trade', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequestElectrical);

      await expect(
        service.create(
          'req1',
          { price: 450, estimatedDays: 3, description: 'x' },
          workerUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject a blocked worker', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);
      // Aplicado ao próprio prestador: bloqueio por worker.
      mockPrismaService.condominiumRestriction.findMany.mockResolvedValue([
        { companyId: null, workerId: 'worker1' },
      ]);

      await expect(
        service.create(
          'req1',
          { price: 450, estimatedDays: 3, description: 'x' },
          workerUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject a worker whose company is blocked', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);
      // Bloquear a empresa cascalha para os prestadores dela (decisão 8).
      mockPrismaService.condominiumRestriction.findMany.mockResolvedValue([
        { companyId: 'comp1', workerId: null },
      ]);

      await expect(
        service.create(
          'req1',
          { price: 450, estimatedDays: 3, description: 'x' },
          workerUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid a duplicate proposal from the same worker', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);
      prisma.budget.findFirst.mockResolvedValue({ id: 'budget0' });

      await expect(
        service.create(
          'req1',
          { price: 450, estimatedDays: 3, description: 'x' },
          workerUser,
        ),
      ).rejects.toThrow(ConflictException);
      expect(prisma.budget.create).not.toHaveBeenCalled();
    });

    it('should create the first budget and move PENDING → BUDGETING', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);
      prisma.budget.findFirst.mockResolvedValue(null);
      prisma.budget.create.mockResolvedValue(mockCreatedBudget);
      prisma.request.update.mockResolvedValue({});

      const result = await service.create(
        'req1',
        {
          price: 450,
          estimatedDays: 3,
          startDate: '2026-11-01',
          description: 'x',
        },
        workerUser,
      );

      expect(prisma.budget.create).toHaveBeenCalledWith({
        data: {
          price: 450,
          estimatedDays: 3,
          startDate: '2026-11-01T00:00:00.000Z',
          description: 'x',
          requestId: 'req1',
          workerId: 'worker1',
        },
        include: expect.anything() as unknown,
      });
      // Decisão 1: o primeiro orçamento abre a cotação.
      expect(prisma.request.update).toHaveBeenCalledWith({
        where: { id: 'req1' },
        data: {
          status: RequestStatus.BUDGETING,
          history: {
            create: {
              oldStatus: RequestStatus.PENDING,
              newStatus: RequestStatus.BUDGETING,
            },
          },
        },
      });
      expect(result.id).toEqual('budget1');
      expect(result.price).toEqual(450);
      expect(result.workerName).toEqual('Prestador X');
      expect(result.workerPhone).toEqual('11999990000');
      expect(result.workerTrade).toEqual(ServiceArea.HYDRAULIC);
      expect(result.workerRatingAvg).toEqual(4.5);
      expect(result.workerRatingCount).toEqual(7);
      expect(result.workerCompanyId).toEqual('comp1');
      expect(result.workerCompanyName).toEqual('Alfa Manutenção');
    });

    it('should not touch the request when it is already BUDGETING', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequestBudgeting);
      prisma.budget.findFirst.mockResolvedValue(null);
      prisma.budget.create.mockResolvedValue(mockCreatedBudget);

      await service.create(
        'req1',
        { price: 450, estimatedDays: 3, description: 'x' },
        workerUser,
      );

      expect(prisma.request.update).not.toHaveBeenCalled();
    });
  });

  describe('findByRequest', () => {
    it('should throw NotFoundException for an unknown request', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(service.findByRequest('nope', syndicUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should give a worker only their own proposals', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequestBudgeting);
      prisma.budget.findMany.mockResolvedValue([mockCreatedBudget]);

      const result = await service.findByRequest('req1', workerUser);

      expect(prisma.budget.findMany).toHaveBeenCalledWith({
        where: { requestId: 'req1', workerId: 'worker1' },
        include: expect.anything() as unknown,
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toHaveLength(1);
    });

    it('should hide budgets from a resident while the request is still quoting', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequestBudgeting);

      const result = await service.findByRequest('req1', residentUser);

      expect(result).toEqual([]);
      expect(prisma.budget.findMany).not.toHaveBeenCalled();
    });

    it('should expose only the approved budget to a resident once approved (Q1)', async () => {
      const approvedBudget = {
        ...mockCreatedBudget,
        status: BudgetStatus.APPROVED,
      };
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: RequestStatus.APPROVED,
        assignedWorkerId: 'worker1',
      });
      prisma.budget.findMany.mockResolvedValue([approvedBudget]);

      const result = await service.findByRequest('req1', residentUser);

      expect(prisma.budget.findMany).toHaveBeenCalledWith({
        where: { requestId: 'req1', status: BudgetStatus.APPROVED },
        include: expect.anything() as unknown,
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].status).toEqual(BudgetStatus.APPROVED);
    });

    it('should give a syndic every proposal', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequestBudgeting);
      prisma.budget.findMany.mockResolvedValue([mockCreatedBudget]);

      await service.findByRequest('req1', syndicUser);

      expect(prisma.budget.findMany).toHaveBeenCalledWith({
        where: { requestId: 'req1' },
        include: expect.anything() as unknown,
        orderBy: { createdAt: 'asc' },
      });
    });
  });

  describe('update', () => {
    it('should throw NotFoundException for an unknown budget', async () => {
      prisma.budget.findUnique.mockResolvedValue(null);

      await expect(
        service.update('nope', { price: 500 }, workerUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should forbid another worker from editing the proposal', async () => {
      prisma.budget.findUnique.mockResolvedValue({
        ...mockCreatedBudget,
        request: mockRequestBudgeting,
      });

      await expect(
        service.update('budget1', { price: 500 }, otherWorker),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid editing a decided proposal', async () => {
      prisma.budget.findUnique.mockResolvedValue({
        ...mockCreatedBudget,
        status: BudgetStatus.APPROVED,
        request: mockRequestBudgeting,
      });

      await expect(
        service.update('budget1', { price: 500 }, workerUser),
      ).rejects.toThrow(ConflictException);
    });

    it('should forbid editing once the quote is closed', async () => {
      prisma.budget.findUnique.mockResolvedValue({
        ...mockCreatedBudget,
        request: { ...mockRequest, status: RequestStatus.APPROVED },
      });

      await expect(
        service.update('budget1', { price: 500 }, workerUser),
      ).rejects.toThrow(ConflictException);
    });

    it('should update only the provided fields', async () => {
      prisma.budget.findUnique.mockResolvedValue({
        ...mockCreatedBudget,
        request: mockRequestBudgeting,
      });
      prisma.budget.update.mockResolvedValue(mockCreatedBudget);

      await service.update(
        'budget1',
        { price: 480, description: 'atualizado' },
        workerUser,
      );

      expect(prisma.budget.update).toHaveBeenCalledWith({
        where: { id: 'budget1' },
        data: { price: 480, description: 'atualizado' },
        include: expect.anything() as unknown,
      });
    });
  });

  describe('remove', () => {
    it('should throw NotFoundException for an unknown budget', async () => {
      prisma.budget.findUnique.mockResolvedValue(null);

      await expect(service.remove('nope', workerUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should forbid another worker from withdrawing the proposal', async () => {
      prisma.budget.findUnique.mockResolvedValue({
        ...mockCreatedBudget,
        request: mockRequestBudgeting,
      });

      await expect(service.remove('budget1', otherWorker)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should delete the active proposal', async () => {
      prisma.budget.findUnique.mockResolvedValue({
        ...mockCreatedBudget,
        request: mockRequestBudgeting,
      });
      prisma.budget.delete.mockResolvedValue({});

      await service.remove('budget1', workerUser);

      expect(prisma.budget.delete).toHaveBeenCalledWith({
        where: { id: 'budget1' },
      });
    });
  });

  describe('approve', () => {
    it('should throw NotFoundException for an unknown request', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(
        service.approve('req1', 'budget1', syndicUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should require BUDGETING to decide a proposal', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);

      await expect(
        service.approve('req1', 'budget1', syndicUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException when the budget belongs to another request', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequestBudgeting);
      prisma.budget.findUnique.mockResolvedValue({
        id: 'budget1',
        requestId: 'otherReq',
        status: BudgetStatus.SUBMITTED,
        workerId: 'worker1',
      });

      await expect(
        service.approve('req1', 'budget1', syndicUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should forbid deciding a proposal that was already decided', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequestBudgeting);
      prisma.budget.findUnique.mockResolvedValue({
        id: 'budget1',
        requestId: 'req1',
        status: BudgetStatus.REJECTED,
        workerId: 'worker1',
      });

      await expect(
        service.approve('req1', 'budget1', syndicUser),
      ).rejects.toThrow(ConflictException);
    });

    it('should approve the chosen budget, reject the others and assign the worker', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequestBudgeting);
      prisma.budget.findUnique.mockResolvedValue({
        id: 'budget1',
        requestId: 'req1',
        status: BudgetStatus.SUBMITTED,
        workerId: 'worker1',
      });
      prisma.budget.updateMany.mockResolvedValue({ count: 1 });
      prisma.budget.update.mockResolvedValue({});
      prisma.request.update.mockResolvedValue({});

      await service.approve('req1', 'budget1', syndicUser);

      expect(prisma.budget.updateMany).toHaveBeenCalledWith({
        where: { requestId: 'req1', NOT: { id: 'budget1' } },
        data: { status: BudgetStatus.REJECTED },
      });
      expect(prisma.budget.update).toHaveBeenCalledWith({
        where: { id: 'budget1' },
        data: { status: BudgetStatus.APPROVED },
      });
      expect(prisma.request.update).toHaveBeenCalledWith({
        where: { id: 'req1' },
        data: {
          status: RequestStatus.APPROVED,
          assignedWorkerId: 'worker1',
          history: {
            create: {
              oldStatus: RequestStatus.BUDGETING,
              newStatus: RequestStatus.APPROVED,
              comment: 'Orçamento aprovado',
            },
          },
        },
      });
    });
  });
});
