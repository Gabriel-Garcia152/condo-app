import { Test, TestingModule } from '@nestjs/testing';
import { CondominiumService } from './condominium.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole, MembershipStatus } from '@condo-app/shared-types';

const mockPrismaService = {
  condominium: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  condominiumMembership: {
    upsert: jest.fn(),
    findMany: jest.fn(),
    groupBy: jest.fn(),
  },
  request: {
    groupBy: jest.fn(),
  },
};

const mockCondominium = {
  id: 'condo1',
  name: 'Residencial das Flores',
  cnpj: '12345678000195',
  address: 'Rua das Palmeiras, 123',
};

describe('CondominiumService', () => {
  let service: CondominiumService;
  let prisma: typeof mockPrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CondominiumService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<CondominiumService>(CondominiumService);
    prisma = module.get(PrismaService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should successfully create a condominium', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);
      prisma.condominium.create.mockResolvedValue(mockCondominium);

      const dto = {
        name: 'Residencial das Flores',
        cnpj: '12345678000195',
        address: 'Rua das Palmeiras, 123',
      };

      const result = await service.create(dto);

      expect(prisma.condominium.findUnique).toHaveBeenCalledWith({
        where: { cnpj: dto.cnpj },
      });
      expect(prisma.condominium.create).toHaveBeenCalledWith({ data: dto });
      expect(result).toEqual({
        id: mockCondominium.id,
        name: mockCondominium.name,
        address: mockCondominium.address,
      });
    });

    it('should throw ConflictException if CNPJ is already in use', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);

      const dto = {
        name: 'Outro Condomínio',
        cnpj: '12345678000195',
        address: 'Outro Endereço',
      };

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('should return an array of condominiums', async () => {
      prisma.condominium.findMany.mockResolvedValue([mockCondominium]);

      const result = await service.findAll();

      expect(prisma.condominium.findMany).toHaveBeenCalledWith({
        where: undefined,
        orderBy: { name: 'asc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].id).toEqual(mockCondominium.id);
    });

    it('should filter by search on name or address', async () => {
      prisma.condominium.findMany.mockResolvedValue([mockCondominium]);

      await service.findAll({ search: 'flores' });

      expect(prisma.condominium.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { name: { contains: 'flores', mode: 'insensitive' } },
            { address: { contains: 'flores', mode: 'insensitive' } },
          ],
        },
        orderBy: { name: 'asc' },
      });
    });
  });

  describe('join', () => {
    const residentUser = {
      id: 'user1',
      role: UserRole.RESIDENT,
      condominiumId: null,
    };

    it('should create a PENDING membership for a resident', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominiumMembership.upsert.mockResolvedValue({
        status: 'PENDING',
      });

      const result = await service.join('condo1', residentUser);

      expect(prisma.condominium.findUnique).toHaveBeenCalledWith({
        where: { id: 'condo1' },
      });
      expect(prisma.condominiumMembership.upsert).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: {
            userId: 'user1',
            condominiumId: 'condo1',
          },
        },
        update: {
          status: 'PENDING',
          approvedById: null,
          approvedAt: null,
        },
        create: {
          userId: 'user1',
          condominiumId: 'condo1',
          status: 'PENDING',
        },
      });
      expect(result).toEqual({ status: 'PENDING' });
    });

    it('should throw NotFoundException when condominium does not exist', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.join('nonexistent', residentUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException for non-resident roles', async () => {
      await expect(
        service.join('condo1', {
          id: 'user2',
          role: UserRole.SYNDIC,
          condominiumId: null,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when user already belongs to a condominium', async () => {
      await expect(
        service.join('condo1', {
          id: 'user3',
          role: UserRole.RESIDENT,
          condominiumId: 'other-condo',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findMembers', () => {
    const syndic = {
      id: 'syndic1',
      role: UserRole.SYNDIC,
      condominiumId: 'condo1',
      membershipStatus: MembershipStatus.APPROVED,
    };

    const membershipRow = {
      user: {
        id: 'user1',
        name: 'João',
        email: 'joao@example.com',
        role: 'RESIDENT',
      },
      status: 'PENDING',
      createdAt: new Date('2026-01-01'),
      approvedAt: null,
    };

    it('should list members of the syndic own condominium', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([membershipRow]);

      const result = await service.findMembers('condo1', undefined, syndic);

      expect(prisma.condominiumMembership.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1' },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].id).toEqual('user1');
      expect(result[0].status).toEqual('PENDING');
    });

    it('should filter by status when provided', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([membershipRow]);

      await service.findMembers('condo1', 'PENDING', syndic);

      expect(prisma.condominiumMembership.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1', status: 'PENDING' },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
    });

    it('should throw ForbiddenException when syndic queries another condominium', async () => {
      await expect(
        service.findMembers('other-condo', undefined, syndic),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for a SYNDIC with pending membership', async () => {
      const pendingSyndic = {
        id: 'syndic1',
        role: UserRole.SYNDIC,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.PENDING,
      };

      await expect(
        service.findMembers('condo1', undefined, pendingSyndic),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for residents', async () => {
      await expect(
        service.findMembers('condo1', undefined, {
          id: 'user1',
          role: UserRole.RESIDENT,
          condominiumId: 'condo1',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findOne', () => {
    it('should return a condominium if found', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);

      const result = await service.findOne('condo1');

      expect(prisma.condominium.findUnique).toHaveBeenCalledWith({
        where: { id: 'condo1' },
      });
      expect(result.id).toEqual(mockCondominium.id);
    });

    it('should throw NotFoundException if condominium not found', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.findOne('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    const admin = {
      id: 'admin1',
      role: UserRole.ADMIN,
      condominiumId: null,
    };

    it('should update a condominium', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominium.update.mockResolvedValue({
        ...mockCondominium,
        name: 'Nome Atualizado',
      });

      const result = await service.update(
        'condo1',
        { name: 'Nome Atualizado' },
        admin,
      );

      expect(prisma.condominium.update).toHaveBeenCalledWith({
        where: { id: 'condo1' },
        data: { name: 'Nome Atualizado' },
      });
      expect(result.name).toEqual('Nome Atualizado');
    });

    it('should throw NotFoundException if condominium to update does not exist', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(
        service.update('nonexistent', { name: 'Novo Nome' }, admin),
      ).rejects.toThrow(NotFoundException);
    });

    it('should allow a SYNDIC to update its own condominium', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominium.update.mockResolvedValue({
        ...mockCondominium,
        name: 'Nome Atualizado',
      });

      const syndic = {
        id: 'syndic1',
        role: UserRole.SYNDIC,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      const result = await service.update(
        'condo1',
        { name: 'Nome Atualizado' },
        syndic,
      );

      expect(prisma.condominium.update).toHaveBeenCalledWith({
        where: { id: 'condo1' },
        data: { name: 'Nome Atualizado' },
      });
      expect(result.name).toEqual('Nome Atualizado');
    });

    it('should throw ForbiddenException when a SYNDIC updates another condominium', async () => {
      const syndic = {
        id: 'syndic1',
        role: UserRole.SYNDIC,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      await expect(
        service.update('condo2', { name: 'Invasão' }, syndic),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for a SYNDIC with pending membership', async () => {
      const pendingSyndic = {
        id: 'syndic1',
        role: UserRole.SYNDIC,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.PENDING,
      };

      await expect(
        service.update('condo1', { name: 'Invasão' }, pendingSyndic),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getStats', () => {
    const syndic = {
      id: 'syndic1',
      role: UserRole.SYNDIC,
      condominiumId: 'condo1',
      membershipStatus: MembershipStatus.APPROVED,
    };

    function mockGroups() {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.request.groupBy
        .mockResolvedValueOnce([
          { status: 'OPEN', _count: { _all: 3 } },
          { status: 'COMPLETED', _count: { _all: 2 } },
        ])
        .mockResolvedValueOnce([
          { area: 'HYDRAULIC', _count: { _all: 4 } },
          { area: 'ELECTRICAL', _count: { _all: 1 } },
        ]);
      prisma.condominiumMembership.groupBy.mockResolvedValue([
        { status: 'APPROVED', _count: { _all: 5 } },
        { status: 'PENDING', _count: { _all: 2 } },
      ]);
      prisma.condominiumMembership.findMany.mockResolvedValue([
        { user: { role: 'SYNDIC' } },
        { user: { role: 'RESIDENT' } },
      ]);
    }

    it('should aggregate request and membership stats for the syndic', async () => {
      mockGroups();

      const result = await service.getStats('condo1', syndic);

      expect(result).toEqual({
        requests: {
          total: 5,
          byStatus: { OPEN: 3, COMPLETED: 2 },
          byArea: { HYDRAULIC: 4, ELECTRICAL: 1 },
        },
        users: {
          total: 7,
          byMembershipStatus: { APPROVED: 5, PENDING: 2 },
          byRole: { SYNDIC: 1, RESIDENT: 1 },
        },
      });
    });

    it('should throw ForbiddenException for a syndic of another condominium', async () => {
      await expect(
        service.getStats('condo2', syndic),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for a syndic with pending membership', async () => {
      await expect(
        service.getStats('condo1', {
          ...syndic,
          membershipStatus: MembershipStatus.PENDING,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when condominium does not exist', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.getStats('condo1', syndic)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('should delete a condominium', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominium.delete.mockResolvedValue(mockCondominium);

      await service.remove('condo1');

      expect(prisma.condominium.delete).toHaveBeenCalledWith({
        where: { id: 'condo1' },
      });
    });

    it('should throw NotFoundException if condominium to delete does not exist', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.remove('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
