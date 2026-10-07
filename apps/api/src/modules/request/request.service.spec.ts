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
  $transaction: jest.fn((arg) =>
    typeof arg === 'function' ? arg(mockPrismaService) : Promise.all(arg),
  ),
};

const mockRequest = {
  id: 'req1',
  title: 'Vazamento na pia',
  description: 'Pia vazando',
  area: 'HYDRAULIC',
  status: 'OPEN',
  createdAt: new Date(),
  updatedAt: new Date(),
  requesterId: 'user1',
  condominiumId: 'condo1',
};

const mockHistory = [
  {
    id: 'hist1',
    oldStatus: null,
    newStatus: 'OPEN',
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
const workerUser = {
  id: 'worker1',
  role: GlobalRole.WORKER,
  condominiumId: null,
};

describe('ALLOWED_TRANSITIONS', () => {
  const ALL_STATUSES = Object.values(RequestStatus);

  it('should keep a rule for every role and every status', () => {
    // A divisão do enum re-tipou a tabela para `Record<EffectiveRole, ...>`, e o
    // compilador garante as 4 chaves de role. O que ele não garante é a chave
    // interna: um status novo que ninguém listasse viraria `undefined` no
    // lookup e o `?.includes` cairia para `allowed = undefined`, recusando
    // qualquer transição daquele status.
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
    // Âncoras que o resto do sistema pressupõe: o prestador só executa o
    // que já foi aprovado, o morador não move status nenhum, e quem opera o
    // dia a dia é o síndico.
    const admin = ALLOWED_TRANSITIONS[GlobalRole.PLATFORM_ADMIN];
    expect(admin[RequestStatus.OPEN]).toContain(RequestStatus.PENDING);
    expect(admin[RequestStatus.OPEN]).toContain(RequestStatus.CANCELED);
    expect(admin[RequestStatus.APPROVED]).toContain(RequestStatus.IN_PROGRESS);

    const syndic = ALLOWED_TRANSITIONS[CondominiumRole.SYNDIC];
    expect(syndic[RequestStatus.OPEN]).toContain(RequestStatus.COMPLETED);
    expect(syndic[RequestStatus.BUDGETING]).toContain(RequestStatus.APPROVED);

    const worker = ALLOWED_TRANSITIONS[GlobalRole.WORKER];
    expect(worker[RequestStatus.APPROVED]).toEqual([RequestStatus.IN_PROGRESS]);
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
        area: 'HYDRAULIC' as const,
        condominiumId: 'condo1',
      };

      const result = await service.create(dto, residentUser);

      expect(prisma.request.create).toHaveBeenCalledWith({
        data: {
          title: dto.title,
          description: dto.description,
          area: dto.area,
          status: 'OPEN',
          requesterId: 'user1',
          condominiumId: 'condo1',
          history: { create: { newStatus: 'OPEN' } },
        },
        include: { requester: { select: { name: true } } },
      });
      expect(result.status).toEqual('OPEN');
    });

    it('should throw ForbiddenException if RESIDENT tries to create for another condominium', async () => {
      const dto = {
        title: 'Vazamento',
        description: 'Teste',
        area: 'HYDRAULIC' as const,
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
        area: 'HYDRAULIC' as const,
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
        area: 'HYDRAULIC' as const,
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
        area: 'HYDRAULIC' as const,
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
        area: 'HYDRAULIC' as const,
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
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should return only condominium requests for SYNDIC', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({}, syndicUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1' },
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should return all requests for ADMIN', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({}, adminUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: {},
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should apply status filter on top of role scoping', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({ status: 'OPEN' }, syndicUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { status: 'OPEN', condominiumId: 'condo1' },
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should ignore condominiumId filter for non-ADMIN roles', async () => {
      prisma.request.findMany.mockResolvedValue([
        { ...mockRequest, history: [] },
      ]);

      await service.findAll({ condominiumId: 'condo2' }, syndicUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1' },
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should filter by requesterId when mine is true for RESIDENT', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({ mine: true }, residentUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { requesterId: 'user1', condominiumId: 'condo1' },
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should filter by requesterId when mine is true for ADMIN', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({ mine: true }, adminUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { requesterId: 'admin1' },
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should list all condominiums for WORKER excluding OPEN', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({}, workerUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { status: { not: 'OPEN' } },
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should apply WORKER status filter on top of excluded OPEN', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll({ status: 'PENDING' }, workerUser);

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { status: 'PENDING' },
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should return empty list for WORKER requesting OPEN status', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      const result = await service.findAll({ status: 'OPEN' }, workerUser);

      expect(result).toEqual([]);
      expect(prisma.request.findMany).not.toHaveBeenCalled();
    });

    it('should allow ADMIN to list WORKER requests of a specific condominium', async () => {
      prisma.request.findMany.mockResolvedValue([]);

      await service.findAll(
        { status: 'PENDING', condominiumId: 'condo5' },
        adminUser,
      );

      expect(prisma.request.findMany).toHaveBeenCalledWith({
        where: { status: 'PENDING', condominiumId: 'condo5' },
        include: { requester: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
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
        status: 'OPEN',
        history: mockHistory,
      });

      await expect(service.findOne('req1', workerUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow WORKER to see a non-OPEN request from any condominium', async () => {
      prisma.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: 'PENDING',
        history: mockHistory,
      });

      const result = await service.findOne('req1', workerUser);

      expect(result.id).toEqual('req1');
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
        include: { requester: { select: { name: true } } },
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
          status: 'PENDING',
          history: [],
          requester: { name: 'Test User' },
        });
      prisma.request.updateMany.mockResolvedValue({ count: 1 });
      prisma.statusHistory.create.mockResolvedValue({});

      const result = await service.updateStatus(
        'req1',
        { status: 'PENDING' },
        syndicUser,
      );

      expect(result.status).toEqual('PENDING');
      expect(prisma.request.updateMany).toHaveBeenCalledWith({
        where: { id: 'req1', updatedAt: mockRequest.updatedAt },
        data: { status: 'PENDING' },
      });
      expect(prisma.statusHistory.create).toHaveBeenCalledWith({
        data: {
          requestId: 'req1',
          oldStatus: 'OPEN',
          newStatus: 'PENDING',
          comment: undefined,
        },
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
          { status: 'PENDING' as const },
          otherSyndic,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for invalid transition', async () => {
      prisma.request.findUnique.mockResolvedValue(mockRequest);

      await expect(
        service.updateStatus(
          'req1',
          { status: 'IN_PROGRESS' as const },
          syndicUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if request does not exist', async () => {
      prisma.request.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStatus(
          'nonexistent',
          { status: 'PENDING' as const },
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
