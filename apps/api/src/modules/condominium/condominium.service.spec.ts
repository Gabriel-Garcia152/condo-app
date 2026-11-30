import { Test, TestingModule } from '@nestjs/testing';
import { CondominiumService } from './condominium.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
} from '@condo-app/shared-types';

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
    findFirst: jest.fn(),
    findUnique: jest.fn(),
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
      role: CondominiumRole.RESIDENT,
      condominiumId: null,
    };

    it('should create a PENDING membership for a resident', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominiumMembership.findUnique.mockResolvedValue(null);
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

    it('should let a SYNDIC join another condominium', async () => {
      // Síndico profissional atende vários condomínios: prendê-lo ao primeiro
      // onde foi promovido o deixava sem caminho para o segundo.
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominiumMembership.findUnique.mockResolvedValue(null);
      prisma.condominiumMembership.upsert.mockResolvedValue({
        status: 'PENDING',
      });

      const result = await service.join('condo1', {
        id: 'syndic1',
        role: CondominiumRole.SYNDIC,
        condominiumId: 'outro-condo',
      });

      expect(result).toEqual({ status: 'PENDING' });
      // O vínculo nasce RESIDENT (default do schema): `join()` não promove.
      expect(prisma.condominiumMembership.upsert).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: { userId: 'syndic1', condominiumId: 'condo1' },
        },
        update: {
          status: 'PENDING',
          approvedById: null,
          approvedAt: null,
        },
        create: {
          userId: 'syndic1',
          condominiumId: 'condo1',
          status: 'PENDING',
        },
      });
    });

    it('should not downgrade an already approved membership', async () => {
      // Sem esta guarda o `upsert` rebaixaria para PENDING, e o próprio
      // síndico derrubaria o próprio acesso.
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        status: 'APPROVED',
        role: 'SYNDIC',
      });

      const result = await service.join('condo1', {
        id: 'syndic1',
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
      });

      expect(result).toEqual({ status: 'APPROVED' });
      expect(prisma.condominiumMembership.upsert).not.toHaveBeenCalled();
    });

    it('should resend a request that is still pending', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        status: 'PENDING',
        role: 'RESIDENT',
      });
      prisma.condominiumMembership.upsert.mockResolvedValue({
        status: 'PENDING',
      });

      const result = await service.join('condo1', residentUser);

      expect(result).toEqual({ status: 'PENDING' });
      expect(prisma.condominiumMembership.upsert).toHaveBeenCalled();
    });

    it('should throw NotFoundException when condominium does not exist', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.join('nonexistent', residentUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it.each([
      ['WORKER', GlobalRole.WORKER],
      ['PLATFORM_ADMIN', GlobalRole.PLATFORM_ADMIN],
    ])('should throw ForbiddenException for %s', async (_label, role) => {
      // Decisão 4.1: role global não entra em condomínio por `join()`.
      await expect(
        service.join('condo1', { id: 'user2', role, condominiumId: null }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should let a resident with an active condominium join another one', async () => {
      // O bloqueio anterior era `if (user.condominiumId)`, que impedia um
      // morador de pedir entrada em um segundo condomínio.
      prisma.condominium.findUnique.mockResolvedValue({
        id: 'condo2',
        name: 'Condomínio B',
      });
      prisma.condominiumMembership.findUnique.mockResolvedValue(null);
      prisma.condominiumMembership.upsert.mockResolvedValue({
        status: 'PENDING',
      });

      const result = await service.join('condo2', {
        id: 'user3',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'other-condo',
      });

      expect(result).toEqual({ status: 'PENDING' });
      expect(prisma.condominiumMembership.upsert).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: { userId: 'user3', condominiumId: 'condo2' },
        },
        update: {
          status: 'PENDING',
          approvedById: null,
          approvedAt: null,
        },
        create: { userId: 'user3', condominiumId: 'condo2', status: 'PENDING' },
      });
    });
  });

  describe('findMembers', () => {
    const syndic = {
      id: 'syndic1',
      role: CondominiumRole.SYNDIC,
      condominiumId: 'condo1',
      membershipStatus: MembershipStatus.APPROVED,
    };

    // A role mora na membership: o mock da linha reproduz o shape que a query
    // devolve, com `role` fora de `user`.
    const membershipRow = {
      user: {
        id: 'user1',
        name: 'João',
        email: 'joao@example.com',
      },
      role: CondominiumRole.RESIDENT,
      status: MembershipStatus.PENDING,
      createdAt: new Date('2026-01-01'),
      approvedAt: null,
    };

    it('should list members of the syndic own condominium', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([membershipRow]);

      const result = await service.findMembers('condo1', undefined, syndic);

      expect(prisma.condominiumMembership.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1' },
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].id).toEqual('user1');
      expect(result[0].status).toEqual(MembershipStatus.PENDING);
      // Regressão: a query lia `user.role`, coluna que não existe mais desde a
      // divisão do enum, e o Prisma derrubava a chamada inteira — a aba
      // Moradores falhava com 500 justamente para o síndico.
      expect(result[0].role).toEqual(CondominiumRole.RESIDENT);
    });

    it('should filter by status when provided', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([membershipRow]);

      await service.findMembers('condo1', 'PENDING', syndic);

      expect(prisma.condominiumMembership.findMany).toHaveBeenCalledWith({
        where: { condominiumId: 'condo1', status: 'PENDING' },
        include: {
          user: { select: { id: true, name: true, email: true } },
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
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.PENDING,
      };

      await expect(
        service.findMembers('condo1', undefined, pendingSyndic),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should let a platform admin list members of any condominium', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([membershipRow]);

      const result = await service.findMembers('other-condo', undefined, {
        id: 'admin1',
        role: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
      });

      expect(prisma.condominiumMembership.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { condominiumId: 'other-condo' } }),
      );
      expect(result).toHaveLength(1);
    });

    it('should throw ForbiddenException for residents', async () => {
      await expect(
        service.findMembers('condo1', undefined, {
          id: 'user1',
          role: CondominiumRole.RESIDENT,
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
      // A projeção pública não expõe o CNPJ: a rota não tem guard.
      expect(result).not.toHaveProperty('cnpj');
    });

    it('should throw NotFoundException if condominium not found', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.findOne('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findDetails', () => {
    const admin = {
      id: 'admin1',
      role: GlobalRole.PLATFORM_ADMIN,
      condominiumId: null,
    };

    it('should return the CNPJ for a platform admin', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);

      const result = await service.findDetails('condo1', admin);

      expect(result).toEqual({
        id: mockCondominium.id,
        name: mockCondominium.name,
        address: mockCondominium.address,
        cnpj: mockCondominium.cnpj,
      });
    });

    it('should allow a SYNDIC to read its own condominium', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);

      const result = await service.findDetails('condo1', {
        id: 'syndic1',
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      });

      expect(result.cnpj).toEqual(mockCondominium.cnpj);
    });

    it('should throw ForbiddenException when a SYNDIC reads another condominium', async () => {
      await expect(
        service.findDetails('condo2', {
          id: 'syndic1',
          role: CondominiumRole.SYNDIC,
          condominiumId: 'condo1',
          membershipStatus: MembershipStatus.APPROVED,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when the condominium does not exist', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.findDetails('nonexistent', admin)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    const admin = {
      id: 'admin1',
      role: GlobalRole.PLATFORM_ADMIN,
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
        role: CondominiumRole.SYNDIC,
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
        role: CondominiumRole.SYNDIC,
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
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.PENDING,
      };

      await expect(
        service.update('condo1', { name: 'Invasão' }, pendingSyndic),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject an update to a CNPJ already used by another condominium', async () => {
      prisma.condominium.findUnique
        .mockResolvedValueOnce(mockCondominium)
        .mockResolvedValueOnce({ id: 'condo2' });

      await expect(
        service.update('condo1', { cnpj: '99999999000199' }, admin),
      ).rejects.toThrow(ConflictException);
      expect(prisma.condominium.update).not.toHaveBeenCalled();
    });

    it('should accept saving the same CNPJ (not a duplicate of itself)', async () => {
      prisma.condominium.findUnique
        .mockResolvedValueOnce(mockCondominium)
        .mockResolvedValueOnce({ id: 'condo1' });
      prisma.condominium.update.mockResolvedValue(mockCondominium);

      const result = await service.update(
        'condo1',
        { cnpj: mockCondominium.cnpj },
        admin,
      );

      expect(prisma.condominium.update).toHaveBeenCalledWith({
        where: { id: 'condo1' },
        data: { cnpj: mockCondominium.cnpj },
      });
      expect(result.cnpj).toEqual(mockCondominium.cnpj);
    });
  });

  describe('getStats', () => {
    const syndic = {
      id: 'syndic1',
      role: CondominiumRole.SYNDIC,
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
      prisma.condominiumMembership.groupBy
        .mockResolvedValueOnce([
          { status: 'APPROVED', _count: { _all: 5 } },
          { status: 'PENDING', _count: { _all: 2 } },
        ])
        .mockResolvedValueOnce([
          { role: 'SYNDIC', _count: { _all: 1 } },
          { role: 'RESIDENT', _count: { _all: 6 } },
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
          byCondominiumRole: { SYNDIC: 1, RESIDENT: 6 },
        },
      });
    });

    it('should not count a global role as a resident', async () => {
      mockGroups();

      await service.getStats('condo1', syndic);

      // Quem tem cargo global não pertence ao condomínio, então a contagem por
      // cargo sai fora. `create`, `update` e `addMembership` já recusam a
      // combinação; este filtro é a rede de proteção da leitura, para um dado
      // inconsistente que entre por migration ou ajuste manual não virar
      // morador na estatística.
      expect(prisma.condominiumMembership.groupBy).toHaveBeenNthCalledWith(2, {
        by: ['role'],
        where: { condominiumId: 'condo1', user: { platformRole: null } },
        _count: { _all: true },
      });
    });

    it('should throw ForbiddenException for a syndic of another condominium', async () => {
      await expect(service.getStats('condo2', syndic)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException for a syndic with pending membership', async () => {
      await expect(
        service.getStats('condo1', {
          ...syndic,
          membershipStatus: MembershipStatus.PENDING,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for residents', async () => {
      await expect(
        service.getStats('condo1', {
          ...syndic,
          role: CondominiumRole.RESIDENT,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should let a platform admin aggregate stats for any condominium', async () => {
      mockGroups();

      const result = await service.getStats('other-condo', {
        id: 'admin1',
        role: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
      });

      expect(result.requests.total).toBe(5);
      expect(prisma.request.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ where: { condominiumId: 'other-condo' } }),
      );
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
