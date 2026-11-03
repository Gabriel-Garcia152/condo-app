import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CondominiumRole,
  MembershipStatus,
  ServiceArea,
} from '@condo-app/shared-types';
import {
  SUPABASE_ANON_CLIENT,
  SUPABASE_ADMIN_CLIENT,
} from './supabase/supabase.constants';

const mockPrismaService = {
  user: {
    findUnique: jest.fn(),
  },
};

const mockAnonClient = {
  auth: {
    signUp: jest.fn(),
    signInWithPassword: jest.fn(),
    refreshSession: jest.fn(),
    resetPasswordForEmail: jest.fn(),
    resend: jest.fn(),
    verifyOtp: jest.fn(),
  },
};

const mockAdminClient = {
  auth: {
    admin: {
      updateUserById: jest.fn(),
      signOut: jest.fn(),
    },
  },
};

const mockConfigService = {
  get: jest.fn().mockReturnValue('http://localhost:3001'),
};

const mockUser = {
  id: '1',
  name: 'Test User',
  email: 'test@example.com',
  platformRole: null,
  condominiumId: 'condo1',
  avatarUrl: null,
  isActive: true,
  phone: '11999990000',
  memberships: [
    {
      condominiumId: 'condo1',
      status: MembershipStatus.APPROVED,
      role: CondominiumRole.RESIDENT,
      condominium: { name: 'Condomínio A' },
    },
  ],
  companyMemberships: [
    {
      companyId: 'company1',
      company: { id: 'company1', name: 'Manutenção Alfa Ltda' },
      trade: ServiceArea.MASONRY,
      ratingAvg: 4.5,
      ratingCount: 2,
    },
  ],
};

const mockSession = {
  access_token: 'access-token',
  refresh_token: 'refresh-token',
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: typeof mockPrismaService;
  let anon: typeof mockAnonClient.auth;
  let admin: typeof mockAdminClient.auth.admin;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: SUPABASE_ANON_CLIENT, useValue: mockAnonClient },
        { provide: SUPABASE_ADMIN_CLIENT, useValue: mockAdminClient },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get(PrismaService);
    anon = module.get<typeof mockAnonClient>(SUPABASE_ANON_CLIENT).auth;
    admin = module.get<typeof mockAdminClient>(SUPABASE_ADMIN_CLIENT).auth
      .admin;

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    it('should call signUp with user metadata and return the confirm-email message', async () => {
      anon.signUp.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });

      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        companyId: 'company1',
      };

      const result = await service.register(dto);

      expect(anon.signUp).toHaveBeenCalledWith({
        email: dto.email,
        password: dto.password,
        options: {
          data: {
            name: dto.name,
            condominiumId: dto.condominiumId,
            companyId: dto.companyId,
          },
          emailRedirectTo: 'http://localhost:3001/auth/callback',
        },
      });
      expect(result).toEqual({
        email: dto.email,
        message: 'Verifique sua caixa de entrada para confirmar o e-mail',
      });
    });

    it('should omit condominiumId/companyId from metadata when not provided', async () => {
      anon.signUp.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });

      await service.register({
        name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
        role: CondominiumRole.RESIDENT,
      });

      expect(anon.signUp).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'Password123',
        options: {
          data: { name: 'Test User' },
          emailRedirectTo: 'http://localhost:3001/auth/callback',
        },
      });
    });

    it('should throw ConflictException if email is already registered', async () => {
      anon.signUp.mockResolvedValue({
        data: { user: null },
        error: {
          message: 'A user with this email address has already been registered',
        },
      });

      await expect(
        service.register({
          name: 'Test User',
          email: 'test@example.com',
          password: 'Password123',
          role: CondominiumRole.RESIDENT,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw BadRequestException with the real message on unexpected supabase error', async () => {
      anon.signUp.mockResolvedValue({
        data: { user: null },
        error: { message: 'boom' },
      });

      const promise = service.register({
        name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
        role: CondominiumRole.RESIDENT,
      });

      await expect(promise).rejects.toThrow(BadRequestException);
      await expect(promise).rejects.toThrow(
        'Não foi possível criar a conta: boom',
      );
    });
  });

  describe('login', () => {
    it('should authenticate and return tokens with the built auth user', async () => {
      anon.signInWithPassword.mockResolvedValue({
        data: { session: mockSession, user: { id: '1' } },
        error: null,
      });
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.login({
        email: 'test@example.com',
        password: 'Password123',
      });

      expect(anon.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'Password123',
      });
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: '1' },
        include: {
          memberships: {
            include: { condominium: { select: { name: true } } },
            orderBy: { createdAt: 'asc' },
          },
          companyMemberships: {
            include: { company: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      expect(result).toEqual({
        access_token: 'access-token',
        refresh_token: 'refresh-token',
        user: {
          id: '1',
          name: 'Test User',
          email: 'test@example.com',
          role: CondominiumRole.RESIDENT,
          platformRole: null,
          condominiumId: 'condo1',
          membershipStatus: MembershipStatus.APPROVED,
          memberships: [
            {
              condominiumId: 'condo1',
              condominiumName: 'Condomínio A',
              role: CondominiumRole.RESIDENT,
              status: MembershipStatus.APPROVED,
            },
          ],
          companyId: 'company1',
          companyName: 'Manutenção Alfa Ltda',
          trade: ServiceArea.MASONRY,
          ratingAvg: 4.5,
          ratingCount: 2,
          phone: '11999990000',
          avatarUrl: undefined,
          isActive: true,
        },
      });
    });

    it('should throw UnauthorizedException if credentials are invalid', async () => {
      anon.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Invalid login credentials' },
      });

      await expect(
        service.login({ email: 'wrong@example.com', password: 'Wrong123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException with not-confirmed message when email is unconfirmed', async () => {
      anon.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Email not confirmed' },
      });

      await expect(
        service.login({ email: 'test@example.com', password: 'Password123' }),
      ).rejects.toThrow('E-mail ainda não confirmado');
    });

    it('should throw UnauthorizedException when no session is returned', async () => {
      anon.signInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: null,
      });

      await expect(
        service.login({ email: 'test@example.com', password: 'Password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if user is inactive', async () => {
      anon.signInWithPassword.mockResolvedValue({
        data: { session: mockSession, user: { id: '1' } },
        error: null,
      });
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        isActive: false,
      });

      await expect(
        service.login({ email: 'test@example.com', password: 'Password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when db user is missing', async () => {
      anon.signInWithPassword.mockResolvedValue({
        data: { session: mockSession, user: { id: '1' } },
        error: null,
      });
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'test@example.com', password: 'Password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refresh', () => {
    it('should refresh the session and return new tokens', async () => {
      anon.refreshSession.mockResolvedValue({
        data: {
          session: { access_token: 'new-access', refresh_token: 'new-refresh' },
          user: { id: '1' },
        },
        error: null,
      });
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.refresh('refresh-token');

      expect(anon.refreshSession).toHaveBeenCalledWith({
        refresh_token: 'refresh-token',
      });
      expect(result.access_token).toEqual('new-access');
      expect(result.refresh_token).toEqual('new-refresh');
    });

    it('should throw UnauthorizedException when no refresh token is provided', async () => {
      await expect(service.refresh('')).rejects.toThrow(UnauthorizedException);
      expect(anon.refreshSession).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when refresh fails', async () => {
      anon.refreshSession.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Invalid Refresh Token' },
      });

      await expect(service.refresh('expired-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('revokes only the current Supabase session using the access token', async () => {
      admin.signOut.mockResolvedValue({ error: null });

      await service.logout('access-token', 'refresh-token');

      expect(admin.signOut).toHaveBeenCalledWith('access-token', 'local');
      expect(anon.refreshSession).not.toHaveBeenCalled();
    });

    it('refreshes an expired access token and revokes the refreshed session', async () => {
      admin.signOut
        .mockResolvedValueOnce({ error: { message: 'JWT expired' } })
        .mockResolvedValueOnce({ error: null });
      anon.refreshSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'new-access-token',
            refresh_token: 'rotated-refresh-token',
          },
          user: { id: '1' },
        },
        error: null,
      });

      await service.logout('expired-access-token', 'refresh-token');

      expect(anon.refreshSession).toHaveBeenCalledWith({
        refresh_token: 'refresh-token',
      });
      expect(admin.signOut).toHaveBeenNthCalledWith(
        1,
        'expired-access-token',
        'local',
      );
      expect(admin.signOut).toHaveBeenNthCalledWith(
        2,
        'new-access-token',
        'local',
      );
    });

    it('does nothing when both cookies are absent', async () => {
      await service.logout(null, null);

      expect(admin.signOut).not.toHaveBeenCalled();
      expect(anon.refreshSession).not.toHaveBeenCalled();
    });
  });

  describe('forgotPassword', () => {
    it('should send a recovery email with a redirect to WEB_APP_URL', async () => {
      anon.resetPasswordForEmail.mockResolvedValue({ error: null });

      const result = await service.forgotPassword('test@example.com');

      expect(anon.resetPasswordForEmail).toHaveBeenCalledWith(
        'test@example.com',
        { redirectTo: 'http://localhost:3001/reset-password' },
      );
      expect(result).toEqual({
        message: 'Enviamos um link de recuperação para o seu e-mail',
      });
    });

    it('should throw BadRequestException when sending fails', async () => {
      anon.resetPasswordForEmail.mockResolvedValue({
        error: { message: 'boom' },
      });

      await expect(service.forgotPassword('test@example.com')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('resendConfirmation', () => {
    it('should resend a signup confirmation email to WEB_APP_URL/auth/callback', async () => {
      anon.resend.mockResolvedValue({ error: null });

      const result = await service.resendConfirmation('test@example.com');

      expect(anon.resend).toHaveBeenCalledWith({
        type: 'signup',
        email: 'test@example.com',
        options: { emailRedirectTo: 'http://localhost:3001/auth/callback' },
      });
      expect(result).toEqual({
        message: 'Enviamos um novo link de confirmação para o seu e-mail',
      });
    });

    it('should throw BadRequestException when resend fails', async () => {
      anon.resend.mockResolvedValue({ error: { message: 'boom' } });

      await expect(
        service.resendConfirmation('test@example.com'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('resetPassword', () => {
    it('should verify the recovery OTP and update the password via admin client', async () => {
      anon.verifyOtp.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      admin.updateUserById.mockResolvedValue({
        data: { user: mockUser },
        error: null,
      });

      const dto = {
        email: 'test@example.com',
        token: 'recovery-otp',
        password: 'NewPassword123',
      };

      const result = await service.resetPassword(dto);

      expect(anon.verifyOtp).toHaveBeenCalledWith({
        email: dto.email,
        token: dto.token,
        type: 'recovery',
      });
      expect(admin.updateUserById).toHaveBeenCalledWith('1', {
        password: dto.password,
      });
      expect(result).toEqual({ message: 'Senha atualizada com sucesso' });
    });

    it('should throw UnauthorizedException when the OTP is invalid', async () => {
      anon.verifyOtp.mockResolvedValue({
        data: { user: null },
        error: { message: 'Token has expired' },
      });

      await expect(
        service.resetPassword({
          email: 'test@example.com',
          token: 'bad-otp',
          password: 'NewPassword123',
        }),
      ).rejects.toThrow(UnauthorizedException);
      expect(admin.updateUserById).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when password update fails', async () => {
      anon.verifyOtp.mockResolvedValue({
        data: { user: { id: '1' } },
        error: null,
      });
      admin.updateUserById.mockResolvedValue({
        data: { user: null },
        error: { message: 'boom' },
      });

      await expect(
        service.resetPassword({
          email: 'test@example.com',
          token: 'otp',
          password: 'NewPassword123',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('verifyEmail', () => {
    it('should verify the email OTP and return a session', async () => {
      anon.verifyOtp.mockResolvedValue({
        data: { session: mockSession, user: { id: '1' } },
        error: null,
      });
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.verifyEmail({
        email: 'test@example.com',
        token: 'email-otp',
      });

      expect(anon.verifyOtp).toHaveBeenCalledWith({
        email: 'test@example.com',
        token: 'email-otp',
        type: 'email',
      });
      expect(result.access_token).toEqual('access-token');
      expect(result.refresh_token).toEqual('refresh-token');
      expect(result.user.id).toEqual('1');
    });

    it('should throw UnauthorizedException when the OTP is invalid', async () => {
      anon.verifyOtp.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Token has expired' },
      });

      await expect(
        service.verifyEmail({ email: 'test@example.com', token: 'bad-otp' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
