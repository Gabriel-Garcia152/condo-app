import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageServiceFacade } from '../storage/storage.service';
import {
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole } from '@condo-app/shared-types';
import { SUPABASE_ADMIN_CLIENT } from '../auth/supabase/supabase.constants';

const mockPrismaService = {
  user: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  condominiumMembership: {
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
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

const mockUser = {
  id: '1',
  name: 'Test User',
  email: 'test@example.com',
  role: UserRole.RESIDENT,
  condominiumId: 'condo1',
  companyId: null,
  avatarUrl: null,
  isActive: true,
};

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
    it('should successfully create a user via auth.admin with an APPROVED membership', async () => {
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
        role: UserRole.SYNDIC,
        condominiumId: 'condo1',
      };

      const result = await service.create(dto);

      expect(admin.createUser).toHaveBeenCalledWith({
        email: dto.email,
        password: dto.password,
        email_confirm: true,
        user_metadata: { name: dto.name, condominiumId: dto.condominiumId },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { role: dto.role, companyId: null },
      });
      expect(prisma.condominiumMembership.update).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: { userId: '1', condominiumId: 'condo1' },
        },
        data: { status: 'APPROVED', approvedAt: expect.any(Date) as Date },
      });
      expect(result.id).toEqual('1');
    });

    it('should create a user without condominium', async () => {
      admin.createUser.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      prisma.condominiumMembership.update.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
      });

      await service.create({
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        role: UserRole.RESIDENT,
      });

      expect(admin.createUser).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        email_confirm: true,
        user_metadata: { name: 'Test User' },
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
          role: UserRole.RESIDENT,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('should return an array of users', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      const result = await service.findAll({});

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { name: 'asc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].id).toEqual(mockUser.id);
    });

    it('should scope to the SYNDIC own condominium and ignore role filter', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      await service.findAll(
        { role: UserRole.WORKER, condominiumId: 'condo2' },
        {
          role: UserRole.SYNDIC,
          condominiumId: 'condo1',
        },
      );

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { role: UserRole.WORKER, condominiumId: 'condo1' },
        orderBy: { name: 'asc' },
      });
    });
  });

  describe('findOne', () => {
    it('should return a user if found', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findOne('1');

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: '1' },
        include: { memberships: { orderBy: { createdAt: 'desc' } } },
      });
      expect(result.id).toEqual(mockUser.id);
    });

    it('should throw NotFoundException if user not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findOne('99')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for SYNDIC accessing a user outside their condominium', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: 'condo2',
      });

      await expect(
        service.findOne('1', {
          role: UserRole.SYNDIC,
          condominiumId: 'condo1',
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

      const result = await service.update('1', { name: 'Updated Name' });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { name: 'Updated Name' },
      });
      expect(admin.updateUserById).not.toHaveBeenCalled();
      expect(result.name).toEqual('Updated Name');
    });

    it('should change password via auth.admin when provided', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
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
  });

  describe('findProspects', () => {
    it('should list pending memberships with user and condominium info', async () => {
      prisma.condominiumMembership.findMany.mockResolvedValue([
        {
          id: 'membership1',
          status: 'PENDING',
          createdAt: new Date('2026-01-01T10:00:00Z'),
          user: {
            id: 'u1',
            name: 'Maria',
            email: 'maria@email.com',
            role: 'RESIDENT',
          },
          condominium: { id: 'c1', name: 'Condomínio A' },
        },
      ]);

      const result = await service.findProspects();

      expect(prisma.condominiumMembership.findMany).toHaveBeenCalledWith({
        where: { status: 'PENDING' },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          condominium: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toEqual([
        {
          userId: 'u1',
          name: 'Maria',
          email: 'maria@email.com',
          role: 'RESIDENT',
          condominiumId: 'c1',
          condominiumName: 'Condomínio A',
          requestedAt: new Date('2026-01-01T10:00:00Z'),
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
      role: UserRole.SYNDIC,
      condominiumId: 'condo1',
    };

    it('should approve a pending member and link the condominium', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ ...mockUser, condominiumId: null })
        .mockResolvedValueOnce({ ...mockUser, condominiumId: 'condo1' });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: 'APPROVED' })
        .mockResolvedValueOnce({ id: 'membership1', status: 'PENDING' });
      prisma.$transaction.mockResolvedValue([]);

      const result = await service.updateAccess(
        '1',
        { status: 'APPROVED' },
        actor,
      );

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result.condominiumId).toEqual('condo1');
    });

    it('should reject a pending member', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
        memberships: [{ condominiumId: 'condo1' }],
      });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: 'APPROVED' })
        .mockResolvedValue({ id: 'membership1', status: 'PENDING' });
      prisma.$transaction.mockResolvedValue([]);

      await service.updateAccess('1', { status: 'REJECTED' }, actor);

      const updateMock = prisma.condominiumMembership.update;
      const updateCalls = updateMock.mock.calls as unknown as Array<
        Array<{ data: { status: string; approvedById: string } }>
      >;
      expect(updateCalls[0][0].data.status).toEqual('REJECTED');
      expect(updateCalls[0][0].data.approvedById).toEqual('syndic1');
    });

    it('should throw NotFoundException when membership does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
      });
      prisma.condominiumMembership.findUnique
        .mockResolvedValueOnce({ status: 'APPROVED' })
        .mockResolvedValue(null);

      await expect(
        service.updateAccess('1', { status: 'APPROVED' }, actor),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if SYNDIC is not an approved member', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
      });
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        status: 'PENDING',
      });

      await expect(
        service.updateAccess('1', { status: 'APPROVED' }, actor),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException if SYNDIC tries to change own access', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...mockUser, id: 'syndic1' });

      await expect(
        service.updateAccess('syndic1', { status: 'APPROVED' }, actor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow ADMIN to approve using a provided condominiumId', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ ...mockUser, condominiumId: null })
        .mockResolvedValue({ ...mockUser, condominiumId: 'condo5' });
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        id: 'membership1',
        status: 'PENDING',
      });
      prisma.$transaction.mockResolvedValue([]);

      const result = await service.updateAccess(
        '1',
        { status: 'APPROVED', condominiumId: 'condo5' },
        { id: 'admin1', role: UserRole.ADMIN, condominiumId: null },
      );

      expect(result.condominiumId).toEqual('condo5');
    });

    it('should throw NotFoundException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateAccess('99', { status: 'APPROVED' }, actor),
      ).rejects.toThrow(NotFoundException);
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
