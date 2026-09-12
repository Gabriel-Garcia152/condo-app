import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { PasswordService } from '../password/password.service';
import { UserRole } from '@condo-app/shared-types';

const mockPrismaService = {
  user: {
    create: jest.fn(),
    findUnique: jest.fn(),
  },
  condominiumMembership: {
    create: jest.fn(),
    findUnique: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn().mockReturnValue('test_jwt_token'),
};

const mockPasswordService = {
  hash: jest.fn().mockResolvedValue('hashed_password'),
  compare: jest.fn().mockResolvedValue(true),
};

const mockUser = {
  id: '1',
  name: 'Test User',
  email: 'test@example.com',
  passwordHash: 'hashed_password',
  role: UserRole.RESIDENT,
  condominiumId: 'condo1',
  companyId: null,
  isActive: true,
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: typeof mockPrismaService;
  let jwt: typeof mockJwtService;
  let passwordService: typeof mockPasswordService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: PasswordService, useValue: mockPasswordService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get(PrismaService);
    jwt = module.get(JwtService);
    passwordService = module.get(PasswordService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    it('should register a new user, create a PENDING membership and return a token', async () => {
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

      const result = await service.register(dto);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: dto.email },
      });
      expect(passwordService.hash).toHaveBeenCalledWith(dto.password);
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash: 'hashed_password',
          role: UserRole.RESIDENT,
          condominiumId: dto.condominiumId,
          companyId: null,
        },
      });
      expect(prisma.condominiumMembership.create).toHaveBeenCalledWith({
        data: {
          userId: mockUser.id,
          condominiumId: dto.condominiumId,
          status: 'PENDING',
        },
      });
      expect(jwt.sign).toHaveBeenCalledWith({
        sub: mockUser.id,
        email: mockUser.email,
        role: mockUser.role,
        condominiumId: mockUser.condominiumId,
        companyId: null,
        isActive: true,
      });

      expect(result).toEqual({
        access_token: 'test_jwt_token',
        user: {
          id: mockUser.id,
          name: mockUser.name,
          email: mockUser.email,
          role: mockUser.role,
          condominiumId: mockUser.condominiumId,
          membershipStatus: 'PENDING',
          companyId: undefined,
          isActive: true,
        },
      });
    });

    it('should register a user without condominium when none is provided', async () => {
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

      const result = await service.register(dto);

      expect(prisma.condominiumMembership.create).not.toHaveBeenCalled();
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash: 'hashed_password',
          role: UserRole.RESIDENT,
          condominiumId: null,
          companyId: null,
        },
      });
      expect(result.user.condominiumId).toBeNull();
      expect(result.user.membershipStatus).toBeUndefined();
    });

    it('should always create the user as RESIDENT regardless of the requested role', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      passwordService.hash.mockResolvedValue('hashed_password');
      prisma.$transaction.mockImplementation(
        (cb: (tx: typeof mockPrismaService) => unknown) =>
          cb(mockPrismaService),
      );
      prisma.user.create.mockResolvedValue(mockUser);

      const dto = {
        name: 'Escalation Attempt',
        email: 'escalation@example.com',
        password: 'password123',
        role: UserRole.ADMIN,
        condominiumId: 'condo1',
        companyId: 'company-x',
      };

      const result = await service.register(dto);

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash: 'hashed_password',
          role: UserRole.RESIDENT,
          condominiumId: dto.condominiumId,
          companyId: null,
        },
      });
      expect(result.user.role).toEqual(UserRole.RESIDENT);
    });

    it('should throw ConflictException if email is already registered', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        role: UserRole.RESIDENT,
        condominiumId: 'condo1',
      };

      await expect(service.register(dto)).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('should authenticate user, load membership and return a token', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      passwordService.compare.mockResolvedValue(true);
      prisma.condominiumMembership.findUnique.mockResolvedValue({
        status: 'APPROVED',
      });

      const dto = {
        email: 'test@example.com',
        password: 'password123',
      };

      const result = await service.login(dto);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: dto.email },
      });
      expect(passwordService.compare).toHaveBeenCalledWith(
        dto.password,
        mockUser.passwordHash,
      );
      expect(prisma.condominiumMembership.findUnique).toHaveBeenCalledWith({
        where: {
          userId_condominiumId: {
            userId: mockUser.id,
            condominiumId: mockUser.condominiumId,
          },
        },
      });
      expect(jwt.sign).toHaveBeenCalledWith({
        sub: mockUser.id,
        email: mockUser.email,
        role: mockUser.role,
        condominiumId: mockUser.condominiumId,
        companyId: null,
        isActive: true,
      });

      expect(result).toEqual({
        access_token: 'test_jwt_token',
        user: {
          id: mockUser.id,
          name: mockUser.name,
          email: mockUser.email,
          role: mockUser.role,
          condominiumId: mockUser.condominiumId,
          membershipStatus: 'APPROVED',
          companyId: undefined,
          isActive: true,
        },
      });
    });

    it('should throw UnauthorizedException if user is not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const dto = {
        email: 'wrong@example.com',
        password: 'password123',
      };

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if password does not match', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);
      passwordService.compare.mockResolvedValue(false);

      const dto = {
        email: 'test@example.com',
        password: 'wrong_password',
      };

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if user is inactive', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        isActive: false,
      });

      const dto = {
        email: 'test@example.com',
        password: 'password123',
      };

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });
  });
});
