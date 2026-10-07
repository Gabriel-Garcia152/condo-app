import { Test, TestingModule } from '@nestjs/testing';
import { RequestService, ALLOWED_TRANSITIONS } from './request.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
  RequestStatus,
  ServiceArea,
} from '@condo-app/shared-types';

type RequestPrismaMock = {
  request: {
    create: jest.Mock;
    findUnique: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    delete: jest.Mock;
  };
  statusHistory: {
    create: jest.Mock;
    deleteMany: jest.Mock;
  };
  budget: { deleteMany: jest.Mock };
  attachment: { deleteMany: jest.Mock };
  rating: { deleteMany: jest.Mock };
  condominiumRestriction: { findMany: jest.Mock };
  $transaction: jest.Mock<
    Promise<unknown>,
    [((tx: RequestPrismaMock) => Promise<unknown>) | Array<Promise<unknown>>]
  >;
};

const mockPrismaService: RequestPrismaMock = {
  request: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
  },
  statusHistory: {
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
  budget: {
    deleteMany: jest.fn(),
  },
  attachment: {
    deleteMany: jest.fn(),
  },
  rating: {
    deleteMany: jest.fn(),
  },
  condominiumRestriction: {
    findMany: jest.fn(),
  },
  $transaction: jest.fn((arg) =>
    typeof arg === 'function' ? arg(mockPrismaService) : Promise.all(arg),
  ),
};

const mockRequest = {
  id: 'req1',
  title: 'Vazamento na pia',
  description: 'Pia vazando',
  area: ServiceArea.HYDRAULIC,
  status: RequestStatus.OPEN,
  createdAt: new Date(),
  updatedAt: new Date(),
  requesterId: 'user1',
  condominiumId: 'condo1',
  assignedWorkerId: null,
};

const mockHistory = [
  {
    id: 'hist1',
    oldStatus: null,
    newStatus: RequestStatus.OPEN,
    changedAt: new Date(),
    comment: null,
  },
];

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
const residentUser = {
  id: 'user1',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
  membershipStatus: MembershipStatus.APPROVED,
};
const otherResident = {
  id: 'user2',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo2',
  membershipStatus: MembershipStatus.APPROVED,
};
const otherSyndic = {
  id: 'syndic2',
  role: CondominiumRole.SYNDIC,
  condominiumId: 'condo2',
  membershipStatus: MembershipStatus.APPROVED,
};
// WORKER_FLOW: o prestador agora tem trade (área do vínculo) — sem trade o
// findAll e a política de acesso não enxergam nada.
const workerUser = {
  id: 'worker1',
  role: GlobalRole.WORKER,
  condominiumId: null,
  trade: ServiceArea.HYDRAULIC,
};

const listInclude = {
  requester: { select: { name: true } },
  assignedWorker: { select: { name: true } },
};
const listOrder = { createdAt: 'desc' as const };

describe('ALLOWED_TRANSITIONS', () => {
  const ALL_STATUSES = Object.values(RequestStatus);

  it('should keep a rule for every role and every status', () => {
    expect(Object.keys(ALLOWED_TRANSITIONS).sort()).toEqual(
      [
        CondominiumRole.RESIDENT,
        CondominiumRole.SYNDIC,
        GlobalRole.PLATFORM_ADMIN,
        GlobalRole.WORKER,
      ].sort(),
    );

    for (const role of Object.keys(ALLOWED_TRANSITIONS)) {
      expect(
        Object.keys(
          ALLOWED_TRANSITIONS[role as keyof typeof ALLOWED_TRANSITIONS],
        ).sort(),
      ).toEqual([...ALL_STATUSES].sort());
    }
  });

  it('should never transition a request to itself', () => {
    for (const byStatus of Object.values(ALLOWED_TRANSITIONS)) {
      for (const [from, to] of Object.entries(byStatus)) {
        expect(to).not.toContain(from);
      }
    }
  });

  it('should leave the request lifecycle to the platform admin and the syndic', () => {
    const admin = ALLOWED_TRANSITIONS[GlobalRole.PLATFORM_ADMIN];
    expect(admin[RequestStatus.OPEN]).toContain(RequestStatus.PENDING);
    expect(admin[RequestStatus.OPEN]).toContain(RequestStatus.CANCELED);
    expect(admin[RequestStatus.PENDING]).toContain(RequestStatus.BUDGETING);
    expect(admin[RequestStatus.APPROVED]).toEqual([
      RequestStatus.IN_PROGRESS,
      RequestStatus.CANCELED,
    ]);
    expect(admin[RequestStatus.VALIDATING]).toContain(RequestStatus.COMPLETED);

    const syndic = ALLOWED_TRANSITIONS[CondominiumRole.SYNDIC];
    expect(syndic[RequestStatus.OPEN]).toContain(RequestStatus.PENDING);
    expect(syndic[RequestStatus.VALIDATING]).toContain(RequestStatus.COMPLETED);
    expect(syndic[RequestStatus.ADJUSTING]).toContain(RequestStatus.BUDGETING);
    // Decisão 4/5 (WORKER_FLOW): sem atalhos — conclusão/abertura saíram do
    // síndico, e `BUDGETING → APPROVED` só existe via aprovação de orçamento.
    expect(syndic[RequestStatus.OPEN]).not.toContain(RequestStatus.COMPLETED);
    expect(syndic[RequestStatus.BUDGETING]).not.toContain(
      RequestStatus.APPROVED,
    );
    expect(syndic[RequestStatus.VALIDATING]).not.toContain(
      RequestStatus.IN_PROGRESS,
    );

    const worker = ALLOWED_TRANSITIONS[GlobalRole.WORKER];
    expect(worker[RequestStatus.APPROVED]).toEqual([RequestStatus.IN_PROGRESS]);
    expect(worker[RequestStatus.IN_PROGRESS]).toEqual([
      RequestStatus.VALIDATING,
    ]);
    expect(worker[RequestStatus.ADJUSTING]).toEqual([RequestStatus.IN_PROGRESS]);
    expect(worker[RequestStatus.OPEN]).toEqual([]);

    const resident = ALLOWED_TRANSITIONS[CondominiumRole.RESIDENT];
    expect(Object.values(resident).every((next) => next.length === 0)).toBe(
      true,
    );
  });
});

describe('RequestService', () => {
  let service: RequestService;
  let prisma: typeof mockPrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RequestService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<RequestService>(RequestService);
    prisma = module.get(PrismaService);

    jest.clearAllMocks();
    // Sem restrição simulada, o worker enxerga a fila normalmente.
    prisma.condominiumRestriction.findMany.mockResolvedValue([]);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a request for the user own condominium', async () => {
      prisma.request.create.mockResolvedValue({
        ...mockRequest,
        history: mockHistory,
      });

      const dto = {
        title: 'Vazamento na pia',
        description: 'Pia vazando',
        area: ServiceArea.HYDRAULIC,
        condominiumId: 'condo1',
      };

      const result = await service.create(dto, residentUser);

      expect(prisma.request.create).toHaveBeenCalledWith({
        data: {
          title: dto.title,
          description: dto.description,
          area: dto.area,
          status: RequestStatus.OPEN,
          requesterId: 'user1',
          condominiumId: 'condo1',
          history: { create: { newStatus: RequestStatus.OPEN } },
        },
        include: { requester: { select: { name: true } } },
      });
      expect(result.status).toEqual(RequestStatus.OPEN);
    });

    it('should throw ForbiddenException if RESIDENT tries to create for another condominium', async () => {
      const dto = {
        title: 'Vazamento',
        description: 'Teste',
        area: ServiceArea.HYDRAULIC,
        condominiumId: 'condo2',
      };

      await expect(service.create(dto, residentUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException if RESIDENT has no approved condominium', async () => {
      const dto = {
        title: 'Vazamento',
        description: 'Teste',
        area: ServiceArea.HYDRAULIC,
        condominiumId: 'condo1',
      };

      await expect(
        service.create(dto, {
          id: 'user1',
          role: CondominiumRole.RESIDENT,
          condominiumId: null,
          membershipStatus: MembershipStatus.APPROVED,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for RESIDENT without APPROVED membership', async () => {
      const dto = {
        title: 'Vazamento',
        description: 'Teste',
        area: ServiceArea.HYDRAULIC,
        condominiumId: 'condo1',
      };

      await expect(
        service.create(dto, {
          id: 'user1',
          role: CondominiumRole.RESIDENT,
          condominiumId: 'condo1',
          membershipStatus: MembershipStatus.PENDING,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if SYNDIC tries to create for another condominium', async () => {
      const dto = {
        title: 'Vazamento',
        description: 'Teste',
        area: ServiceArea.HYDRAULIC,
        condominiumId: 'condo2',
      };

      await expect(service.create(dto, syndicUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow ADMIN to create for any condominium', async () => {
      prisma.request.create.mockResolvedValue({
        ...mockRequest,
        history: mockHistory,
      });

      const dto = {
        title: 'Vazamento',
        description: 'Teste',
        area: ServiceArea.HYDRAULIC,
        condominiumId: 'condo999',
      };

      const result = await service.create(dto, adminUser);
      expect(result).toBeDefined();
    });
  });

  describe('findAll', () => {
    it('should return condominium requests for RESIDENT', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({}, residentUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1' },
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should return only condominium requests for SYNDIC', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({}, syndicUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1' },
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should return all requests for ADMIN', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({}, adminUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: {},
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should apply status filter on top of role scoping', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({ status: RequestStatus.OPEN }, syndicUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { status: RequestStatus.OPEN, condominiumId: 'condo1' },
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should ignore condominiumId filter for non-ADMIN roles', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({ condominiumId: 'condo2' }, syndicUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1' },
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should filter by requesterId when mine is true for RESIDENT', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({ mine: true }, residentUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { requesterId: 'user1', condominiumId: 'condo1' },
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should filter by requesterId when mine is true for ADMIN', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({ mine: true }, adminUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { requesterId: 'admin1' },
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should return empty list for WORKER without trade', async () => {
      const noTradeWorker = { ...workerUser, trade: undefined };

      const result = await service.findAll({}, noTradeWorker);

      expect(result).toEqual([]);
      expect(prisma.condominiumRestriction.findMany).not.toHaveBeenCalled();
      expect(prisma.request.findMany).not.toHaveBeenCalled();
    });

    it('should list quoting queue and attributed services for WORKER', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({}, workerUser);

      expect(prisma.condominiumRestriction.findMany).toHaveBeenCalledWith({
        where: { OR: [{ workerId: 'worker1' }] },
        select: { condominiumId: true },
      });
      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            {
              area: ServiceArea.HYDRAULIC,
              status: { in: [RequestStatus.PENDING, RequestStatus.BUDGETING] },
            },
            {
              assignedWorkerId: 'worker1',
              status: {
                in: [
                  RequestStatus.APPROVED,
                  RequestStatus.IN_PROGRESS,
                  RequestStatus.VALIDATING,
                  RequestStatus.ADJUSTING,
                  RequestStatus.COMPLETED,
                  RequestStatus.CANCELED,
                ],
              },
            },
          ],
        },
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should hide condominiums where the worker or company is blocked', async () => {
      prisma.condominiumRestriction.findMany.mockResolvedValue([
        { condominiumId: 'condo-blocked' },
      ]);
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({}, workerUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            condominiumId: { notIn: ['condo-blocked'] },
          }),
        }),
      );
    });

    it('should apply WORKER status filter within the queue', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({ status: RequestStatus.PENDING }, workerUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            {
              area: ServiceArea.HYDRAULIC,
              status: { in: [RequestStatus.PENDING] },
            },
            { assignedWorkerId: 'worker1', status: { in: [] } },
          ],
        },
        include: listInclude,
        orderBy: listOrder,
      });
    });

    it('should return empty list for WORKER requesting OPEN status', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      const result = await service.findAll(
        { status: RequestStatus.OPEN },
        workerUser,
      );

      expect(result).toEqual([]);
      expect(prisma.request.findMany).not.toHaveBeenCalled();
    });

    it('should return empty list when WORKER filters a foreign area', async () => {
      const result = await service.findAll(
        { area: ServiceArea.ELECTRICAL },
        workerUser,
      );

      expect(result).toEqual([]);
      expect(prisma.request.findMany).not.toHaveBeenCalled();
    });

    it('should allow ADMIN to list WORKER requests of a specific condominium', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll(
        { status: RequestStatus.PENDING, condominiumId: 'condo5' },
        adminUser,
      );

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { status: RequestStatus.PENDING, condominiumId: 'condo5' },
        include: listInclude,
        orderBy: listOrder,
      });
    });
  });

  describe('findOne', () => {
    it('should return a request for the owner RESIDENT', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        history: mockHistory,
      });

      const result = await service.findOne('req1', residentUser);

      expect(result.id).toEqual('req1');
    });

    it('should throw ForbiddenException if RESIDENT tries to see another user request', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        history: mockHistory,
      });

      await expect(service.findOne('req1', otherResident)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException if SYNDIC tries to see another condominium request', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        history: mockHistory,
      });

      await expect(service.findOne('req1', otherSyndic)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow SYNDIC to see requests from own condominium', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        history: mockHistory,
      });

      const result = await service.findOne('req1', syndicUser);

      expect(result.id).toEqual('req1');
    });

    it('should throw NotFoundException if request does not exist', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(service.findOne('nonexistent', adminUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should block WORKER from seeing an OPEN request', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: RequestStatus.OPEN,
        history: mockHistory,
      });

      await expect(service.findOne('req1', workerUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow WORKER to see a PENDING request from a free condominium', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: RequestStatus.PENDING,
        history: mockHistory,
      });

      const result = await service.findOne('req1', workerUser);

      expect(result.id).toEqual('req1');
    });

    it('should block WORKER from a condominium where the company is blocked', async () => {
      prisma.condominiumRestriction.findMany.mockResolvedValue([
        { companyId: 'company1', workerId: null },
      ]);
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: RequestStatus.PENDING,
        history: mockHistory,
      });

      await expect(
        service.findOne(
          'req1',
          { ...workerUser, companyId: 'company1' },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update', () => {
    it('should update a request for ADMIN', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);
      prisma.request.update.mockResolvedValue({
        ...mockRequest,
        title: 'Novo',
        history: [],
      });

      const result = await service.update('req1', { title: 'Novo' }, adminUser);

      expect(result.title).toEqual('Novo');
    });

    it('should allow the owner RESIDENT to update their own request', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);
      prisma.request.update.mockResolvedValue({
        ...mockRequest,
        title: 'Novo',
        history: [],
      });

      const result = await service.update(
        'req1',
        { title: 'Novo' },
        residentUser,
      );

      expect(result.title).toEqual('Novo');
    });

    it('should throw ForbiddenException if RESIDENT tries to update another user request', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);

      const otherResidentSameCondo = {
        id: 'userX',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      await expect(
        service.update('req1', { title: 'Novo' }, otherResidentSameCondo),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if SYNDIC tries to update another user request', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);

      await expect(
        service.update('req1', { title: 'Novo' }, syndicUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should only update the allowed fields', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);
      prisma.request.update.mockResolvedValue({
        ...mockRequest,
        title: 'Novo',
        history: [],
      });

      await service.update(
        'req1',
        { title: 'Novo', description: 'Nova descrição' },
        residentUser,
      );

      expect(prisma.request.update).toHaveBeenCalledWith({
        where: { id: 'req1' },
        data: { title: 'Novo', description: 'Nova descrição' },
        include: listInclude,
      });
    });

    it('should throw NotFoundException if request does not exist', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(
        service.update('nonexistent', { title: 'Novo' }, adminUser),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('should allow SYNDIC to transition OPEN to PENDING for own condominium', async () => {
      prisma.request.findUnique
        .mockResolvedValueOnce(mockRequest)
        .mockResolvedValueOnce({
          ...mockRequest,
          status: RequestStatus.PENDING,
          history: [],
          requester: { name: 'Test User' },
        });
      prisma.request.updateMany.mockResolvedValue({ count: 1 });
      prisma.statusHistory.create.mockResolvedValue({});

      const result = await service.updateStatus(
        'req1',
        { status: RequestStatus.PENDING },
        syndicUser,
      );

      expect(result.status).toEqual(RequestStatus.PENDING);
      expect(prisma.request.updateMany).toHaveBeenCalledWith({
        where: { id: 'req1', updatedAt: mockRequest.updatedAt },
        data: { status: RequestStatus.PENDING },
      });
      expect(prisma.statusHistory.create).toHaveBeenCalledWith({
        data: {
          requestId: 'req1',
          oldStatus: RequestStatus.OPEN,
          newStatus: RequestStatus.PENDING,
          comment: undefined,
        },
      });
    });

    it('should block WORKER from executing a service they are not assigned to', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: RequestStatus.APPROVED,
      });

      await expect(
        service.updateStatus(
          'req1',
          { status: RequestStatus.IN_PROGRESS },
          workerUser,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.request.updateMany).not.toHaveBeenCalled();
      expect(prisma.statusHistory.create).not.toHaveBeenCalled();
    });

    it('should allow WORKER to start an assigned service', async () => {
      const assignedMock = {
        ...mockRequest,
        status: RequestStatus.APPROVED,
        assignedWorkerId: 'worker1',
      };
      prisma.request.findUnique
        .mockResolvedValueOnce(assignedMock)
        .mockResolvedValueOnce({
          ...assignedMock,
          status: RequestStatus.IN_PROGRESS,
          history: [],
          requester: { name: 'Test User' },
        });
      prisma.request.updateMany.mockResolvedValue({ count: 1 });
      prisma.statusHistory.create.mockResolvedValue({});

      const result = await service.updateStatus(
        'req1',
        { status: RequestStatus.IN_PROGRESS },
        workerUser,
      );

      expect(result.status).toEqual(RequestStatus.IN_PROGRESS);
      expect(prisma.request.updateMany).toHaveBeenCalledWith({
        where: { id: 'req1', updatedAt: assignedMock.updatedAt },
        data: { status: RequestStatus.IN_PROGRESS },
      });
    });

    it('should throw ConflictException on concurrent modification', async () => {
      const futureDate = new Date(Date.now() + 10000);
      prisma.request.findUnique.mockResolvedValueOnce({
        ...mockRequest,
        updatedAt: futureDate,
      });
      prisma.request.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.updateStatus('req1', { status: 'PENDING' }, syndicUser),
      ).rejects.toThrow(ConflictException);
      expect(prisma.statusHistory.create).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException if SYNDIC tries to transition request from another condominium', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);

      await expect(
        service.updateStatus(
          'req1',
          { status: RequestStatus.PENDING },
          otherSyndic,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for invalid transition', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);

      await expect(
        service.updateStatus(
          'req1',
          { status: RequestStatus.IN_PROGRESS },
          syndicUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if request does not exist', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStatus(
          'nonexistent',
          { status: RequestStatus.PENDING },
          adminUser,
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should delete a request', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);
      prisma.request.delete.mockResolvedValue(mockRequest);

      await service.remove('req1', adminUser);

      expect(prisma.request.delete).toHaveBeenCalledWith({
        where: { id: 'req1' },
      });
    });

    it('should throw NotFoundException if request does not exist', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(service.remove('nonexistent', adminUser)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});