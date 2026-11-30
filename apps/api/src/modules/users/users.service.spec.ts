import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageServiceFacade } from '../storage/storage.service';
import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
  ServiceArea,
} from '@condo-app/shared-types';
import { SUPABASE_ADMIN_CLIENT } from '../auth/supabase/supabase.constants';

const mockPrismaService = {
  condominium: {
    findUnique: jest.fn(),
  },
  company: {
    findUnique: jest.fn(),
  },
  companyMembership: {
    upsert: jest.fn(),
    deleteMany: jest.fn(),
  },
  user: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
    deleteMany: jest.fn(),
  },
  condominiumMembership: {
    create: jest.fn(),
    update: jest.fn(),
    upsert: jest.fn(),
    delete: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockAdminClient = {
  auth: {
    admin: {
      createUser: jest.fn(),
      updateUserById: jest.fn(),
      deleteUser: jest.fn(),
    },
  },
};

const mockStorageService = {
  upload: jest.fn().mockResolvedValue({
    url: 'http://example.com/avatar.jpg',
    key: 'avatars/avatar.jpg',
  }),
  delete: jest.fn().mockResolvedValue(undefined),
};

/** Include padrão usado pelo service ao montar a resposta. */
const MEMBERSHIP_INCLUDE = {
  memberships: {
    include: { condominium: { select: { name: true } } },
    orderBy: { createdAt: 'asc' },
  },
  companyMemberships: {
    include: { company: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  },
};

const mockUser = {
  id: '1',
  name: 'Test User',
  email: 'test@example.com',
  platformRole: null,
  condominiumId: 'condo1',
  companyId: null,
  avatarUrl: null,
  isActive: true,
  memberships: [
    {
      condominiumId: 'condo1',
      status: MembershipStatus.APPROVED,
      role: CondominiumRole.RESIDENT,
      condominium: { name: 'Condomínio A' },
    },
  ],
};

/**
 * Argumento do último `upsert` de vínculo. O mock é `jest.fn()` sem tipagem,
 * então ler `.mock.calls` direto dispara `no-unsafe-member-access`; o genérico
 * devolve o tipo que o teste precisa sem `any` no meio.
 */
function lastUpsertArgs<T>(): T {
  const mock = mockPrismaService.condominiumMembership.upsert as unknown as {
    mock: { calls: unknown[][] };
  };
  return mock.mock.calls[mock.mock.calls.length - 1][0] as T;
}

const mockRunTransaction = (tx: typeof mockPrismaService) =>
  mockPrismaService.$transaction.mockImplementation(
    (cb: (tx: typeof mockPrismaService) => unknown) => cb(tx),
  );

describe('UsersService', () => {
  let service: UsersService;
  let prisma: typeof mockPrismaService;
  let admin: typeof mockAdminClient.auth.admin;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: SUPABASE_ADMIN_CLIENT, useValue: mockAdminClient },
        { provide: StorageServiceFacade, useValue: mockStorageService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    prisma = module.get(PrismaService);
    admin = module.get<typeof mockAdminClient>(SUPABASE_ADMIN_CLIENT).auth
      .admin;

    jest.clearAllMocks();
    mockRunTransaction(mockPrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a resident with an APPROVED membership carrying the role', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      prisma.user.update.mockResolvedValue(mockUser);
      prisma.condominiumMembership.update.mockResolvedValue({
        id: 'membership1',
      });
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
      };

      const result = await service.create(dto);

      expect(admin.createUser).toHaveBeenCalledWith({
        email: dto.email,
        password: dto.password,
        email_confirm: true,
        user_metadata: { name: dto.name, condominiumId: dto.condominiumId },
      });
      // `role` vai para o vínculo, nunca para o usuário.
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { platformRole: null, phone: null },
      });
      expect(prisma.condominiumMembership.update).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: { userId: '1', condominiumId: 'condo1' },
        },
        data: {
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.SYNDIC,
          approvedAt: expect.any(Date) as Date,
        },
      });
      expect(result.id).toEqual('1');
    });

    it('should default the membership role to RESIDENT when omitted', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      prisma.condominiumMembership.update.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue(mockUser);

      await service.create({
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        condominiumId: 'condo1',
      });

      expect(prisma.condominiumMembership.update).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: { userId: '1', condominiumId: 'condo1' },
        },
        data: {
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.RESIDENT,
          approvedAt: expect.any(Date) as Date,
        },
      });
    });

    it('should create a platform admin without any membership', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      prisma.user.update.mockResolvedValue(mockUser);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        platformRole: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
        memberships: [],
      });

      await service.create({
        name: 'Admin',
        email: 'admin@example.com',
        password: 'password123',
        platformRole: GlobalRole.PLATFORM_ADMIN,
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: {
          platformRole: GlobalRole.PLATFORM_ADMIN,
          phone: null,
        },
      });
      expect(prisma.condominiumMembership.update).not.toHaveBeenCalled();
    });

    it('should create a worker with a company bind and no condominium membership', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      prisma.user.update.mockResolvedValue(mockUser);
      prisma.company.findUnique.mockResolvedValue({ id: 'company1' });
      prisma.companyMembership.upsert.mockResolvedValue({
        id: 'membership1',
      });
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        platformRole: GlobalRole.WORKER,
        condominiumId: null,
        memberships: [],
      });

      await service.create({
        name: 'Prestador',
        email: 'worker@example.com',
        password: 'password123',
        phone: '11999990000',
        platformRole: GlobalRole.WORKER,
        companyId: 'company1',
        trade: ServiceArea.HYDRAULIC,
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { platformRole: GlobalRole.WORKER, phone: '11999990000' },
      });
      expect(prisma.company.findUnique).toHaveBeenCalledWith({
        where: { id: 'company1' },
        select: { id: true },
      });
      // Revisão 4.1: o vínculo empresa↔prestador nasce obrigatoriamente aqui.
      expect(prisma.companyMembership.upsert).toHaveBeenCalledWith({
        where: { userId_companyId: { userId: '1', companyId: 'company1' } },
        update: { trade: ServiceArea.HYDRAULIC },
        create: {
          userId: '1',
          companyId: 'company1',
          trade: ServiceArea.HYDRAULIC,
        },
      });
      expect(prisma.condominiumMembership.update).not.toHaveBeenCalled();
    });

    it('should throw ConflictException if email is already registered', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: null },
        error: {
          message: 'A user with this email address has already been registered',
        },
      });

      await expect(
        service.create({
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
          condominiumId: 'condo1',
        }),
      ).rejects.toThrow(ConflictException);
    });

    const workerBase = {
      name: 'Prestador',
      email: 'worker@example.com',
      password: 'password123',
      platformRole: GlobalRole.WORKER,
      companyId: 'company1',
      trade: ServiceArea.MASONRY,
      phone: '11999990000',
    };

    it.each([
      ['companyId', { companyId: undefined }],
      ['trade', { trade: undefined }],
      ['phone', { phone: undefined }],
    ])('should reject a worker without %s', async (_field, override) => {
      await expect(
        service.create({ ...workerBase, ...override }),
      ).rejects.toThrow(BadRequestException);
      expect(admin.createUser).not.toHaveBeenCalled();
    });

    it('should reject a worker linked to an unknown company', async () => {
      prisma.company.findUnique.mockResolvedValue(null);

      await expect(service.create(workerBase)).rejects.toThrow(
        'Empresa informada no vínculo não encontrada',
      );
      expect(admin.createUser).not.toHaveBeenCalled();
    });

    it('should throw a generic ConflictException for other Supabase errors', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'boom' },
      });

      await expect(
        service.create({
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
          condominiumId: 'condo1',
        }),
      ).rejects.toThrow('Não foi possível criar o usuário');
    });

    it('should compensate a failed transaction by deleting the created user', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      admin.deleteUser.mockResolvedValue({ error: null });
      prisma.user.deleteMany.mockResolvedValue({ count: 1 });
      prisma.$transaction.mockRejectedValueOnce(new Error('tx failed'));

      await expect(
        service.create({
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
          condominiumId: 'condo1',
        }),
      ).rejects.toThrow('tx failed');
      expect(admin.deleteUser).toHaveBeenCalledWith('1');
      expect(prisma.user.deleteMany).toHaveBeenCalledWith({
        where: { id: '1' },
      });
    });

    it('should disable the local user when compensation cannot delete the auth user', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      admin.deleteUser.mockResolvedValue({ error: new Error('delete failed') });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      prisma.$transaction.mockRejectedValueOnce(new Error('tx failed'));

      await expect(
        service.create({
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
          condominiumId: 'condo1',
        }),
      ).rejects.toThrow('tx failed');
      expect(prisma.user.deleteMany).not.toHaveBeenCalled();
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { isActive: false },
      });
    });

    it('should swallow a failure to disable the orphaned local user', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      admin.deleteUser.mockResolvedValue({ error: new Error('delete failed') });
      prisma.user.updateMany.mockRejectedValueOnce(new Error('disable failed'));
      prisma.$transaction.mockRejectedValueOnce(new Error('tx failed'));

      await expect(
        service.create({
          name: 'Test User',
          email: 'test@example.com',
          password: 'password123',
          condominiumId: 'condo1',
        }),
      ).rejects.toThrow('tx failed');
      expect(prisma.user.updateMany).toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return an array of users', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      const result = await service.findAll({});

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {},
        include: MEMBERSHIP_INCLUDE,
        orderBy: { name: 'asc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].id).toEqual(mockUser.id);
    });

    it('should filter by condominium role through the membership, not the active pointer', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      await service.findAll({ role: CondominiumRole.SYNDIC });

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            memberships: {
              some: { role: CondominiumRole.SYNDIC },
            },
          },
        }),
      );
    });

    it('should scope a SYNDIC to their own condominium, overriding the query filter', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      await service.findAll(
        { role: CondominiumRole.SYNDIC, condominiumId: 'condo2' },
        { role: CondominiumRole.SYNDIC, condominiumId: 'condo1' },
      );

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            memberships: {
              some: {
                role: CondominiumRole.SYNDIC,
                condominiumId: 'condo1',
                status: MembershipStatus.APPROVED,
              },
            },
          },
        }),
      );
    });

    it('should not leak other condominiums to a SYNDIC', async () => {
      // O síndico também pode chamar `GET /users`. A query já o limita ao
      // próprio condomínio, mas a resposta vinha com a lista completa de
      // vínculos (e com status pendente/recusado) de cada morador.
      prisma.user.findMany.mockResolvedValue([
        {
          ...mockUser,
          memberships: [
            {
              condominiumId: 'condo1',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.RESIDENT,
              condominium: { name: 'Condomínio A' },
            },
            {
              condominiumId: 'condo2',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.SYNDIC,
              condominium: { name: 'Condomínio B' },
            },
            {
              condominiumId: 'condo3',
              status: MembershipStatus.PENDING,
              role: CondominiumRole.RESIDENT,
              condominium: { name: 'Condomínio C' },
            },
          ],
        },
      ]);

      const [result] = await service.findAll(
        {},
        { role: CondominiumRole.SYNDIC, condominiumId: 'condo1' },
      );

      expect(result.membershipsWithStatus).toBeUndefined();
      expect(result.memberships?.map((m) => m.condominiumId)).toEqual([
        'condo1',
      ]);
    });

    it('should give a platform admin every link, with status', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      const [result] = await service.findAll(
        {},
        { role: GlobalRole.PLATFORM_ADMIN, condominiumId: null },
      );

      expect(result.membershipsWithStatus).toEqual([
        {
          condominiumId: 'condo1',
          condominiumName: 'Condomínio A',
          role: CondominiumRole.RESIDENT,
          status: MembershipStatus.APPROVED,
        },
      ]);
      expect(result.memberships).toHaveLength(1);
    });

    it('should filter by platform role independently of memberships', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      await service.findAll({ platformRole: GlobalRole.PLATFORM_ADMIN });

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { platformRole: GlobalRole.PLATFORM_ADMIN },
        }),
      );
    });
  });

  describe('findOne', () => {
    it('should return a user if found', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findOne('1');

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: '1' },
        include: {
          memberships: {
            include: { condominium: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
          },
          companyMemberships: {
            include: { company: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      expect(result.id).toEqual(mockUser.id);
    });

    it('should resolve the role from the active membership', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        memberships: [
          {
            condominiumId: 'condo1',
            status: MembershipStatus.APPROVED,
            role: CondominiumRole.SYNDIC,
            condominium: { name: 'Condomínio A' },
          },
        ],
      });

      const result = await service.findOne('1');

      expect(result.role).toEqual(CondominiumRole.SYNDIC);
      expect(result.platformRole).toBeNull();
      expect(result.memberships).toEqual([
        {
          condominiumId: 'condo1',
          condominiumName: 'Condomínio A',
          role: CondominiumRole.SYNDIC,
          status: MembershipStatus.APPROVED,
        },
      ]);
    });

    it('should let platformRole win over the active membership role', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        platformRole: GlobalRole.PLATFORM_ADMIN,
        memberships: [
          {
            condominiumId: 'condo1',
            status: MembershipStatus.APPROVED,
            role: CondominiumRole.RESIDENT,
            condominium: { name: 'Condomínio A' },
          },
        ],
      });

      const result = await service.findOne('1');

      expect(result.role).toEqual(GlobalRole.PLATFORM_ADMIN);
    });

    it('should null out a dangling active condominium pointer', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: 'condo9',
        memberships: [],
      });

      const result = await service.findOne('1');

      expect(result.condominiumId).toBeNull();
      expect(result.membershipStatus).toBeUndefined();
    });

    it('should not reveal the other condominiums to a SYNDIC', async () => {
      // A rota é compartilhada com o síndico. O `findAll` corta a lista no
      // condomínio de quem perguntou; o `findOne` chamava `toResponse` sem
      // opção nenhuma, então o síndico lia em que outros condomínios o morador
      // da própria portaria está vinculado.
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        memberships: [
          {
            condominiumId: 'condo1',
            status: MembershipStatus.APPROVED,
            role: CondominiumRole.RESIDENT,
            condominium: { name: 'Condomínio A' },
          },
          {
            condominiumId: 'condo2',
            status: MembershipStatus.APPROVED,
            role: CondominiumRole.SYNDIC,
            condominium: { name: 'Condomínio B' },
          },
        ],
      });

      const result = await service.findOne('1', {
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
      });

      expect(result.memberships).toEqual([
        {
          condominiumId: 'condo1',
          condominiumName: 'Condomínio A',
          role: CondominiumRole.RESIDENT,
          status: MembershipStatus.APPROVED,
        },
      ]);
      expect(result.membershipsWithStatus).toBeUndefined();
    });

    it('should show every condominium to a platform admin', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findOne('1', {
        role: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
      });

      // O admin precisa enxergar pendente e recusado para administrar, então
      // para ele o corte não vale — e `membershipsWithStatus` é o campo dele.
      expect(result.memberships).toHaveLength(1);
      expect(result.membershipsWithStatus).toEqual([
        {
          condominiumId: 'condo1',
          condominiumName: 'Condomínio A',
          role: CondominiumRole.RESIDENT,
          status: MembershipStatus.APPROVED,
        },
      ]);
    });

    it('should throw NotFoundException if user not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findOne('99')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for SYNDIC accessing a user outside their condominium', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        memberships: [
          {
            condominiumId: 'condo2',
            status: MembershipStatus.APPROVED,
            role: CondominiumRole.RESIDENT,
            condominium: { name: 'Condomínio B' },
          },
        ],
      });

      await expect(
        service.findOne('1', {
          role: CondominiumRole.SYNDIC,
          condominiumId: 'condo1',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should deny a SYNDIC without an active condominium even when the target also has none', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
        memberships: [],
      });

      await expect(
        service.findOne('1', {
          role: CondominiumRole.SYNDIC,
          condominiumId: null,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update', () => {
    it('should update a user without password change', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        name: 'Updated Name',
      });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...mockUser,
        name: 'Updated Name',
      });

      const result = await service.update('1', { name: 'Updated Name' });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { name: 'Updated Name' },
      });
      expect(admin.updateUserById).not.toHaveBeenCalled();
      expect(result.name).toEqual('Updated Name');
    });

    it('should deactivate a user without touching the condominium scope', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.update.mockResolvedValue({ ...mockUser, isActive: false });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...mockUser,
        isActive: false,
      });

      const result = await service.update('1', { isActive: false });

      // Desativar não move ninguém de condomínio: um admin inativo continua
      // vinculado aos condomínios dele e volta ativo onde parou.
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { isActive: false },
      });
      expect(result.isActive).toEqual(false);
    });

    it('should promote to a global role when no link is left', async () => {
      // Sem nenhum vínculo, o `resolveUserContext` já devolve o ponteiro como
      // `null` (ele está pendurado), então a promoção não precisa soltar nada:
      // basta gravar o cargo.
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
        memberships: [],
      });
      prisma.condominiumMembership.findFirst.mockResolvedValue(null);
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        platformRole: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
      });
      prisma.companyMembership.deleteMany.mockResolvedValue({ count: 0 });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...mockUser,
        platformRole: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
      });

      await service.update('1', { platformRole: GlobalRole.PLATFORM_ADMIN });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { platformRole: GlobalRole.PLATFORM_ADMIN },
      });
      // Sair de escopo de condomínio para cargo global remove o vínculo de
      // empresa do prestador, se houver.
      expect(prisma.companyMembership.deleteMany).toHaveBeenCalledWith({
        where: { userId: '1' },
      });
    });

    it('should refuse promoting while the same patch links a condominium', async () => {
      // Recusar os vínculos existentes não bastaria: o mesmo PATCH poderia
      // reconectar o que a regra proíbe, se o admin mandasse `condominiumId`
      // junto com a promoção.
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        memberships: [],
      });
      prisma.condominiumMembership.findFirst.mockResolvedValue(null);

      await expect(
        service.update('1', {
          platformRole: GlobalRole.PLATFORM_ADMIN,
          condominiumId: 'condo9',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it.each([MembershipStatus.APPROVED, MembershipStatus.PENDING])(
      'should refuse promoting to a global role while a %s link exists',
      async (status) => {
        // Regressão: a promoção zerava só o ponteiro e os vínculos sobraram.
        // O aprovado continuava na roster e na estatística; o pendente
        // continuava sendo conta como pedido de entrada — para alguém cujo
        // cargo é global e cuja membership é inerte.
        prisma.user.findUnique.mockResolvedValue(mockUser);
        prisma.condominiumMembership.findFirst.mockResolvedValue({
          id: 'membership1',
          status,
        });

        await expect(
          service.update('1', { platformRole: GlobalRole.PLATFORM_ADMIN }),
        ).rejects.toThrow(BadRequestException);
        expect(prisma.user.update).not.toHaveBeenCalled();
      },
    );

    it('should refuse giving a provider a condominium link', async () => {
      // O mesmo vale para WORKER: a separação cargo global × vínculo é o
      // mesmo eixo, e o cargo do prestador também não convive com moradia.
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.condominiumMembership.findFirst.mockResolvedValue({
        id: 'membership1',
        status: MembershipStatus.APPROVED,
      });

      await expect(
        service.update('1', {
          platformRole: GlobalRole.WORKER,
          companyId: 'c1',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should restore a condominium scope when clearing the global role', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        platformRole: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
      });
      prisma.condominiumMembership.findFirst.mockResolvedValue({
        condominiumId: 'condo1',
      });
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        platformRole: null,
        condominiumId: 'condo1',
      });
      prisma.companyMembership.deleteMany.mockResolvedValue({ count: 0 });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...mockUser,
        platformRole: null,
        condominiumId: 'condo1',
      });

      await service.update('1', { platformRole: null });

      // Rebaixar para "usuário comum" não pode deixar a pessoa sem escopo
      // algum; ela volta para um dos vínculos que já tinha.
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: {
          platformRole: null,
          condominium: { connect: { id: 'condo1' } },
        },
      });
    });

    it('should refuse to turn someone into a provider with no company', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      await expect(
        service.update('1', { platformRole: GlobalRole.WORKER }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should change password via auth.admin when provided', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.findUniqueOrThrow.mockResolvedValue(mockUser);
      admin.updateUserById.mockResolvedValue({
        data: { user: mockUser },
        error: null,
      });
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        name: 'Updated Name',
      });

      await service.update('1', { password: 'new_password' });

      expect(admin.updateUserById).toHaveBeenCalledWith('1', {
        password: 'new_password',
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: {},
      });
    });

    it('should write a role change to the active membership instead of the user', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.findUniqueOrThrow.mockResolvedValue(mockUser);

      await service.update('1', { role: CondominiumRole.SYNDIC });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: {},
      });
      expect(prisma.condominiumMembership.update).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: { userId: '1', condominiumId: 'condo1' },
        },
        data: { role: CondominiumRole.SYNDIC },
      });
    });
  });

  describe('findProspects', () => {
    it('should list pending memberships with the membership role', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([
        {
          id: 'membership1',
          status: MembershipStatus.PENDING,
          role: CondominiumRole.RESIDENT,
          createdAt: new Date('2026-01-01T10:00:00Z'),
          user: {
            id: 'u1',
            name: 'Maria',
            email: 'maria@email.com',
            platformRole: null,
          },
          condominium: { id: 'c1', name: 'Condomínio A' },
        },
      ]);

      const result = await service.findProspects();

      expect(prisma.condominiumMembership.findMany).toHaveBeenCalledWith({
        where: { status: MembershipStatus.PENDING },
        include: {
          user: {
            select: { id: true, name: true, email: true, platformRole: true },
          },
          condominium: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toEqual([
        {
          userId: 'u1',
          name: 'Maria',
          email: 'maria@email.com',
          role: CondominiumRole.RESIDENT,
          condominiumId: 'c1',
          condominiumName: 'Condomínio A',
          requestedAt: '2026-01-01T10:00:00.000Z',
        },
      ]);
    });

    it('should return an empty list when there are no pending memberships', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([]);

      const result = await service.findProspects();

      expect(result).toEqual([]);
    });
  });

  describe('updateAccess', () => {
    const actor = {
      id: 'syndic1',
      role: CondominiumRole.SYNDIC,
      condominiumId: 'condo1',
    };

    it('should approve a pending member and link the condominium', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ ...mockUser, condominiumId: null })
        .mockResolvedValueOnce({
          ...mockUser,
          condominiumId: 'condo1',
          memberships: [
            {
              condominiumId: 'condo1',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.RESIDENT,
              condominium: { name: 'Condomínio A' },
            },
          ],
        });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: MembershipStatus.APPROVED })
        .mockResolvedValueOnce({
          id: 'membership1',
          status: MembershipStatus.PENDING,
          role: CondominiumRole.RESIDENT,
        });
      prisma.$transaction.mockResolvedValue([]);

      const result = await service.updateAccess(
        '1',
        { status: MembershipStatus.APPROVED },
        actor,
      );

      // Regressão: a aprovação procurava "outro vínculo aprovado" para
      // preencher o vazio, e excluía justamente o que estava sendo aprovado.
      // Como a pessoa não tinha condomínio nenhum, o ponteiro voltava `null`
      // depois de aprovada e ela continuava trancada no painel.
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { condominiumId: 'condo1' },
      });
      expect(prisma.condominiumMembership.findFirst).not.toHaveBeenCalled();
      expect(result.condominiumId).toEqual('condo1');
    });

    it('should keep the membership role when approving without an explicit role', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ ...mockUser, condominiumId: null })
        .mockResolvedValueOnce({
          ...mockUser,
          condominiumId: 'condo1',
          memberships: [
            {
              condominiumId: 'condo1',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.SYNDIC,
              condominium: { name: 'Condomínio A' },
            },
          ],
        });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: MembershipStatus.APPROVED })
        .mockResolvedValueOnce({
          id: 'membership1',
          status: MembershipStatus.PENDING,
          role: CondominiumRole.SYNDIC,
        });
      prisma.condominiumMembership.findFirst.mockResolvedValue({
        condominiumId: 'condo1',
      });
      prisma.$transaction.mockResolvedValue([]);

      await service.updateAccess(
        '1',
        { status: MembershipStatus.APPROVED },
        actor,
      );

      const calls = prisma.condominiumMembership.update.mock.calls as Array<
        Array<{ data: { role: CondominiumRole } }>
      >;
      expect(calls[0][0].data.role).toEqual(CondominiumRole.SYNDIC);
    });

    it('should not steal the active condominium when approving a second link', async () => {
      // O ponteiro ativo é o escopo lido pela policy: trocá-lo na aprovação
      // mudaria o que a pessoa enxerga sem ela pedir nada.
      prisma.user.findUnique
        .mockResolvedValueOnce({ ...mockUser, condominiumId: 'condo1' })
        .mockResolvedValue({ ...mockUser, condominiumId: 'condo1' });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: MembershipStatus.APPROVED })
        .mockResolvedValueOnce({
          id: 'membership2',
          status: MembershipStatus.PENDING,
          role: CondominiumRole.RESIDENT,
        });
      prisma.$transaction.mockResolvedValue([]);

      const result = await service.updateAccess(
        '1',
        { status: MembershipStatus.APPROVED, condominiumId: 'condo2' },
        { id: 'admin1', role: GlobalRole.PLATFORM_ADMIN, condominiumId: null },
      );

      expect(result.condominiumId).toEqual('condo1');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should fill the empty scope with the approved link', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ ...mockUser, condominiumId: null })
        .mockResolvedValueOnce({
          ...mockUser,
          condominiumId: 'condo2',
          memberships: [
            {
              condominiumId: 'condo2',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.RESIDENT,
              condominium: { name: 'Condomínio B' },
            },
          ],
        });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: MembershipStatus.APPROVED })
        .mockResolvedValueOnce({
          id: 'membership2',
          status: MembershipStatus.PENDING,
          role: CondominiumRole.RESIDENT,
        });
      prisma.condominiumMembership.findFirst.mockResolvedValue({
        condominiumId: 'condo2',
      });
      prisma.$transaction.mockResolvedValue([]);

      const result = await service.updateAccess(
        '1',
        { status: MembershipStatus.APPROVED, condominiumId: 'condo2' },
        { id: 'admin1', role: GlobalRole.PLATFORM_ADMIN, condominiumId: null },
      );

      expect(result.condominiumId).toEqual('condo2');
    });

    it('should reject a pending member', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
        memberships: [
          {
            condominiumId: 'condo1',
            status: MembershipStatus.PENDING,
            role: CondominiumRole.RESIDENT,
            condominium: { name: 'Condomínio A' },
          },
        ],
      });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: MembershipStatus.APPROVED })
        .mockResolvedValue({
          id: 'membership1',
          status: MembershipStatus.PENDING,
          role: CondominiumRole.RESIDENT,
        });
      prisma.condominiumMembership.findFirst.mockResolvedValue(null);
      prisma.$transaction.mockResolvedValue([]);

      await service.updateAccess(
        '1',
        { status: MembershipStatus.REJECTED },
        actor,
      );

      const updateMock = prisma.condominiumMembership.update;
      const updateCalls = updateMock.mock.calls as unknown as Array<
        Array<{ data: { status: string; approvedById: string } }>
      >;
      expect(updateCalls[0][0].data.status).toEqual('REJECTED');
      expect(updateCalls[0][0].data.approvedById).toEqual('syndic1');
    });

    it('should move the scope to another approved link when rejecting the active one', async () => {
      // Zerar o ponteiro deixaria a pessoa sem escopo nenhum mesmo tendo
      // outro condomínio aprovado.
      prisma.user.findUnique
        .mockResolvedValueOnce({
          ...mockUser,
          condominiumId: 'condo1',
          memberships: [
            {
              condominiumId: 'condo1',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.SYNDIC,
              condominium: { name: 'Condomínio A' },
            },
            {
              condominiumId: 'condo9',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.RESIDENT,
              condominium: { name: 'Condomínio I' },
            },
          ],
        })
        .mockResolvedValueOnce({
          ...mockUser,
          condominiumId: 'condo9',
          memberships: [
            {
              condominiumId: 'condo1',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.SYNDIC,
              condominium: { name: 'Condomínio A' },
            },
            {
              condominiumId: 'condo9',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.RESIDENT,
              condominium: { name: 'Condomínio I' },
            },
          ],
        });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: MembershipStatus.APPROVED })
        .mockResolvedValueOnce({
          id: 'membership1',
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.SYNDIC,
        });
      prisma.condominiumMembership.findFirst.mockResolvedValue({
        condominiumId: 'condo9',
      });
      prisma.$transaction.mockResolvedValue([]);

      const result = await service.updateAccess(
        '1',
        { status: MembershipStatus.REJECTED },
        actor,
      );

      // O vínculo rejeitado ainda está APPROVED no banco enquanto a query
      // roda, então ele precisa ser excluído: sem o `not` o fallback devolveria
      // o próprio condomínio que está sendo abandonado.
      expect(prisma.condominiumMembership.findFirst).toHaveBeenCalledWith({
        where: {
          userId: '1',
          status: MembershipStatus.APPROVED,
          condominiumId: { not: 'condo1' },
        },
        orderBy: { createdAt: 'asc' },
        select: { condominiumId: true },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { condominiumId: 'condo9' },
      });
      expect(result.condominiumId).toEqual('condo9');
    });

    it('should clear the active pointer when rejecting the only approved link', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: 'condo1',
        memberships: [
          {
            condominiumId: 'condo1',
            status: MembershipStatus.PENDING,
            role: CondominiumRole.RESIDENT,
            condominium: { name: 'Condomínio A' },
          },
        ],
      });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: MembershipStatus.APPROVED })
        .mockResolvedValue({
          id: 'membership1',
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.RESIDENT,
        });
      prisma.condominiumMembership.findFirst.mockResolvedValue(null);
      prisma.$transaction.mockResolvedValue([]);

      await service.updateAccess(
        '1',
        { status: MembershipStatus.REJECTED },
        actor,
      );

      const userUpdate = prisma.user.update;
      expect(userUpdate).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { condominiumId: null },
      });
    });

    it('should throw NotFoundException when membership does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
      });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: MembershipStatus.APPROVED })
        .mockResolvedValue(null);

      await expect(
        service.updateAccess('1', { status: MembershipStatus.APPROVED }, actor),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if SYNDIC is not an approved member', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
      });
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        status: MembershipStatus.PENDING,
      });

      await expect(
        service.updateAccess('1', { status: MembershipStatus.APPROVED }, actor),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException if SYNDIC tries to change own access', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...mockUser, id: 'syndic1' });

      await expect(
        service.updateAccess(
          'syndic1',
          { status: MembershipStatus.APPROVED },
          actor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it.each([GlobalRole.PLATFORM_ADMIN, GlobalRole.WORKER])(
      'should throw ForbiddenException if SYNDIC targets a %s',
      async (platformRole) => {
        // Para o prestador o vínculo de condomínio é inerte — a permissão vem
        // da empresa —, então o síndico não tem o que aprovar ali.
        prisma.user.findUnique.mockResolvedValue({ ...mockUser, platformRole });

        await expect(
          service.updateAccess(
            '1',
            { status: MembershipStatus.APPROVED },
            actor,
          ),
        ).rejects.toThrow(ForbiddenException);
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it('should allow a platform admin to approve using a provided condominiumId', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ ...mockUser, condominiumId: null })
        .mockResolvedValue({
          ...mockUser,
          condominiumId: 'condo5',
          memberships: [
            {
              condominiumId: 'condo5',
              status: MembershipStatus.APPROVED,
              role: CondominiumRole.RESIDENT,
              condominium: { name: 'Condomínio E' },
            },
          ],
        });
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        id: 'membership1',
        status: MembershipStatus.PENDING,
        role: CondominiumRole.RESIDENT,
      });
      prisma.condominiumMembership.findFirst.mockResolvedValue({
        condominiumId: 'condo5',
      });
      prisma.$transaction.mockResolvedValue([]);

      const result = await service.updateAccess(
        '1',
        { status: MembershipStatus.APPROVED, condominiumId: 'condo5' },
        { id: 'admin1', role: GlobalRole.PLATFORM_ADMIN, condominiumId: null },
      );

      expect(result.condominiumId).toEqual('condo5');
    });

    it('should throw NotFoundException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateAccess(
          '99',
          { status: MembershipStatus.APPROVED },
          actor,
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('addMembership', () => {
    const admin = { id: 'admin1', role: GlobalRole.PLATFORM_ADMIN };

    it.each([GlobalRole.PLATFORM_ADMIN, GlobalRole.WORKER])(
      'should refuse linking a %s to a condominium',
      async (platformRole) => {
        // O vínculo de cargo global é inerte, então aceitá-lo só colocaria uma
        // conta de plataforma na roster do prédio e nas estatísticas de
        // morador. A promoção recusa o mesmo combo; se este caminho aceitasse,
        // o admin recriaria por aqui o que a promoção não deixa passar.
        prisma.user.findUnique.mockResolvedValue({
          id: '1',
          condominiumId: null,
          platformRole,
        });

        await expect(
          service.addMembership('1', { condominiumId: 'condo9' }, admin),
        ).rejects.toThrow(BadRequestException);
        expect(prisma.condominiumMembership.upsert).not.toHaveBeenCalled();
      },
    );

    it('should create an APPROVED membership with the given role', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: null,
        platformRole: null,
      });
      prisma.condominium.findUnique.mockResolvedValue({ id: 'condo9' });
      prisma.condominiumMembership.upsert.mockResolvedValue({});
      prisma.user.update.mockResolvedValue({});
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...mockUser,
        condominiumId: 'condo9',
        memberships: [
          {
            condominiumId: 'condo9',
            status: MembershipStatus.APPROVED,
            role: CondominiumRole.SYNDIC,
            condominium: { name: 'Condomínio I' },
          },
        ],
      });

      const result = await service.addMembership(
        '1',
        { condominiumId: 'condo9', role: CondominiumRole.SYNDIC },
        admin,
      );

      expect(prisma.condominiumMembership.upsert).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: { userId: '1', condominiumId: 'condo9' },
        },
        update: {
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.SYNDIC,
          approvedById: 'admin1',
          approvedAt: expect.any(Date) as Date,
        },
        create: {
          userId: '1',
          condominiumId: 'condo9',
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.SYNDIC,
          approvedById: 'admin1',
          approvedAt: expect.any(Date) as Date,
        },
      });
      // Sem escopo, o vínculo novo ocupa o vazio.
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { condominiumId: 'condo9' },
      });
      expect(result.membershipsWithStatus).toEqual([
        {
          condominiumId: 'condo9',
          condominiumName: 'Condomínio I',
          role: CondominiumRole.SYNDIC,
          status: MembershipStatus.APPROVED,
        },
      ]);
    });

    it('should default to RESIDENT when no role is given', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: 'condo1',
      });
      prisma.condominium.findUnique.mockResolvedValue({ id: 'condo9' });
      prisma.condominiumMembership.upsert.mockResolvedValue({});
      prisma.user.findUniqueOrThrow.mockResolvedValue(mockUser);

      await service.addMembership('1', { condominiumId: 'condo9' }, admin);

      const upsertArgs = lastUpsertArgs<{
        create: { role: CondominiumRole };
      }>();
      expect(upsertArgs.create.role).toEqual(CondominiumRole.RESIDENT);
    });

    it('should not steal the active condominium', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: 'condo1',
      });
      prisma.condominium.findUnique.mockResolvedValue({ id: 'condo9' });
      prisma.condominiumMembership.upsert.mockResolvedValue({});
      prisma.user.findUniqueOrThrow.mockResolvedValue(mockUser);

      await service.addMembership('1', { condominiumId: 'condo9' }, admin);

      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should update the role when the link already exists', async () => {
      // `upsert` de propósito: revogar depois e revincular não pode esbarrar
      // na chave única, e promover um pedido pendente é o mesmo par.
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: 'condo1',
      });
      prisma.condominium.findUnique.mockResolvedValue({ id: 'condo1' });
      prisma.condominiumMembership.upsert.mockResolvedValue({});
      prisma.user.findUniqueOrThrow.mockResolvedValue(mockUser);

      await service.addMembership(
        '1',
        { condominiumId: 'condo1', role: CondominiumRole.SYNDIC },
        admin,
      );

      const upsertArgs = lastUpsertArgs<{
        update: { status: MembershipStatus; role: CondominiumRole };
      }>();
      expect(upsertArgs.update).toMatchObject({
        status: MembershipStatus.APPROVED,
        role: CondominiumRole.SYNDIC,
      });
    });

    it('should throw NotFoundException when the condominium does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: null,
      });
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(
        service.addMembership('1', { condominiumId: 'condo9' }, admin),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when the user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.addMembership('99', { condominiumId: 'condo9' }, admin),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('removeMembership', () => {
    it('should delete the link and move the scope to another approved one', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: 'condo1',
      });
      prisma.condominiumMembership.findUnique.mockResolvedValue({ id: 'm1' });
      prisma.condominiumMembership.findFirst.mockResolvedValue({
        condominiumId: 'condo9',
      });
      prisma.condominiumMembership.delete.mockResolvedValue({});
      prisma.user.update.mockResolvedValue({});
      prisma.$transaction.mockResolvedValue([]);
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...mockUser,
        condominiumId: 'condo9',
        memberships: [
          {
            condominiumId: 'condo9',
            status: MembershipStatus.APPROVED,
            role: CondominiumRole.RESIDENT,
            condominium: { name: 'Condomínio I' },
          },
        ],
      });

      const result = await service.removeMembership('1', 'condo1');

      expect(prisma.condominiumMembership.delete).toHaveBeenCalledWith({
        where: { id: 'm1' },
      });
      // O vínculo removido ainda existe como APPROVED quando o fallback é
      // procurado; se não for excluído, o escopo migraria para ele mesmo.
      expect(prisma.condominiumMembership.findFirst).toHaveBeenCalledWith({
        where: {
          userId: '1',
          status: MembershipStatus.APPROVED,
          condominiumId: { not: 'condo1' },
        },
        orderBy: { createdAt: 'asc' },
        select: { condominiumId: true },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { condominiumId: 'condo9' },
      });
      expect(result.condominiumId).toEqual('condo9');
    });

    it('should clear the pointer when no other approved link remains', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: 'condo1',
      });
      prisma.condominiumMembership.findUnique.mockResolvedValue({ id: 'm1' });
      prisma.condominiumMembership.findFirst.mockResolvedValue(null);
      prisma.condominiumMembership.delete.mockResolvedValue({});
      prisma.user.update.mockResolvedValue({});
      prisma.$transaction.mockResolvedValue([]);
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
        memberships: [],
      });

      const result = await service.removeMembership('1', 'condo1');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { condominiumId: null },
      });
      expect(result.condominiumId).toBeNull();
    });

    it('should not touch the pointer when removing a secondary link', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: 'condo1',
      });
      prisma.condominiumMembership.findUnique.mockResolvedValue({ id: 'm2' });
      prisma.condominiumMembership.delete.mockResolvedValue({});
      prisma.$transaction.mockResolvedValue([]);
      prisma.user.findUniqueOrThrow.mockResolvedValue(mockUser);

      await service.removeMembership('1', 'condo9');

      expect(prisma.condominiumMembership.findFirst).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when the link does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: '1',
        condominiumId: 'condo1',
      });
      prisma.condominiumMembership.findUnique.mockResolvedValue(null);

      await expect(service.removeMembership('1', 'condo9')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findMyCondominiums', () => {
    it('should return only approved memberships', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([
        {
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.SYNDIC,
          condominium: { id: 'condo1', name: 'Condomínio A' },
        },
      ]);

      const result = await service.findMyCondominiums('1');

      expect(prisma.condominiumMembership.findMany).toHaveBeenCalledWith({
        where: { userId: '1', status: MembershipStatus.APPROVED },
        include: { condominium: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toEqual([
        {
          condominiumId: 'condo1',
          condominiumName: 'Condomínio A',
          role: CondominiumRole.SYNDIC,
          status: MembershipStatus.APPROVED,
        },
      ]);
    });
  });

  describe('switchCondominium', () => {
    it('should move the active pointer to an approved membership', async () => {
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        status: MembershipStatus.APPROVED,
      });
      prisma.user.update.mockResolvedValue({});
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...mockUser,
        condominiumId: 'condo2',
        memberships: [
          {
            condominiumId: 'condo2',
            status: MembershipStatus.APPROVED,
            role: CondominiumRole.RESIDENT,
            condominium: { name: 'Condomínio B' },
          },
        ],
      });

      const result = await service.switchCondominium('1', 'condo2');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { condominiumId: 'condo2' },
      });
      expect(result.condominiumId).toEqual('condo2');
    });

    it('should throw NotFoundException for a condominium the user does not belong to', async () => {
      prisma.condominiumMembership.findUnique.mockResolvedValue(null);

      await expect(service.switchCondominium('1', 'condo9')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException when the membership is not approved', async () => {
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        status: MembershipStatus.PENDING,
      });

      await expect(service.switchCondominium('1', 'condo2')).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should delete the prisma user and the auth user', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.delete.mockResolvedValue(mockUser);
      admin.deleteUser.mockResolvedValue({
        data: { user: mockUser },
        error: null,
      });

      await service.remove('1');

      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: '1' } });
      expect(admin.deleteUser).toHaveBeenCalledWith('1');
    });

    it('should throw NotFoundException if trying to delete non-existent user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.remove('99')).rejects.toThrow(NotFoundException);
    });
  });
});
