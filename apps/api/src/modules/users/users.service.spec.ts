import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../password/password.service';
import { StorageServiceFacade } from '../storage/storage.service';
import {
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole } from '@condo-app/shared-types';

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
    findUnique: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockPasswordService = {
  hash: jest.fn().mockResolvedValue('hashed_password'),
  compare: jest.fn(),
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
  passwordHash: 'hashed_password',
  role: UserRole.RESIDENT,
  condominiumId: 'condo1',
  companyId: null,
  avatarUrl: null,
};

describe('UsersService', () => {
  let service: UsersService;
  let prisma: typeof mockPrismaService;
  let passwordService: typeof mockPasswordService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: PasswordService, useValue: mockPasswordService },
        { provide: StorageServiceFacade, useValue: mockStorageService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    prisma = module.get(PrismaService);
    passwordService = module.get(PasswordService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should successfully create a user with an APPROVED membership', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      passwordService.hash.mockResolvedValue('hashed_password');
      prisma.$transaction.mockImplementation(
        (cb: (tx: typeof mockPrismaService) => unknown) =>
          cb(mockPrismaService),
      );
      prisma.user.create.mockResolvedValue(mockUser);
      prisma.condominiumMembership.create.mockResolvedValue({
        id: 'membership1',
      });

      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        role: UserRole.RESIDENT,
        condominiumId: 'condo1',
      };

      const result = await service.create(dto);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: dto.email },
      });
      expect(passwordService.hash).toHaveBeenCalledWith(dto.password);
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash: 'hashed_password',
          role: dto.role,
          condominiumId: dto.condominiumId,
          companyId: null,
        },
      });
      expect(prisma.condominiumMembership.create).toHaveBeenCalledWith({
        data: {
          userId: mockUser.id,
          condominiumId: dto.condominiumId,
          status: 'APPROVED',
        },
      });
      expect(result).toEqual({
        id: mockUser.id,
        name: mockUser.name,
        email: mockUser.email,
        role: mockUser.role,
        condominiumId: mockUser.condominiumId,
        companyId: undefined,
        avatarUrl: undefined,
      });
    });

    it('should create a user without condominium when none is provided', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      passwordService.hash.mockResolvedValue('hashed_password');
      prisma.$transaction.mockImplementation(
        (cb: (tx: typeof mockPrismaService) => unknown) =>
          cb(mockPrismaService),
      );
      prisma.user.create.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
      });

      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        role: UserRole.RESIDENT,
      };

      await service.create(dto);

      expect(prisma.condominiumMembership.create).not.toHaveBeenCalled();
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash: 'hashed_password',
          role: dto.role,
          condominiumId: null,
          companyId: null,
        },
      });
    });

    it('should throw ConflictException if email is already in use', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        role: UserRole.RESIDENT,
        condominiumId: 'condo1',
      };

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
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

    it('should apply filters when provided', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      await service.findAll({
        role: UserRole.RESIDENT,
        condominiumId: 'condo1',
      });

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { role: UserRole.RESIDENT, condominiumId: 'condo1' },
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
      expect(result.name).toEqual('Updated Name');
    });

    it('should hash new password if provided during update', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      passwordService.hash.mockResolvedValue('new_hashed_password');
      prisma.user.update.mockResolvedValue({
        ...mockUser,
        passwordHash: 'new_hashed_password',
      });

      await service.update('1', { password: 'new_password' });

      expect(passwordService.hash).toHaveBeenCalledWith('new_password');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { passwordHash: 'new_hashed_password' },
      });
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
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        id: 'membership1',
        status: 'PENDING',
      });
      prisma.$transaction.mockResolvedValue([]);

      const result = await service.updateAccess(
        '1',
        { status: 'APPROVED' },
        actor,
      );

      expect(prisma.condominiumMembership.findUnique).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: { userId: '1', condominiumId: 'condo1' },
        },
      });
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result.condominiumId).toEqual('condo1');
    });

    it('should reject a pending member', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
      });
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        id: 'membership1',
        status: 'PENDING',
      });
      prisma.$transaction.mockResolvedValue([]);

      await service.updateAccess('1', { status: 'REJECTED' }, actor);

      const updateMock = prisma.condominiumMembership.update;
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'membership1' } }),
      );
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
      prisma.condominiumMembership.findUnique.mockResolvedValue(null);

      await expect(
        service.updateAccess('1', { status: 'APPROVED' }, actor),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateAccess('99', { status: 'APPROVED' }, actor),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for a SYNDIC without a condominium', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        condominiumId: null,
      });

      await expect(
        service.updateAccess(
          '1',
          { status: 'APPROVED' },
          { id: 'syndic1', role: UserRole.SYNDIC, condominiumId: null },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('remove', () => {
    it('should delete a user', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      prisma.user.delete.mockResolvedValue(mockUser);

      await service.remove('1');

      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: '1' } });
    });

    it('should throw NotFoundException if trying to delete non-existent user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.remove('99')).rejects.toThrow(NotFoundException);
    });
  });
});
