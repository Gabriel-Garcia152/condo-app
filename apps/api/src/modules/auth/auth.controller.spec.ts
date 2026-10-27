import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CondominiumRole } from '@condo-app/shared-types';

const mockAuthUser = {
  id: '1',
  name: 'Test User',
  email: 'test@example.com',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
  membershipStatus: 'APPROVED',
  companyId: undefined,
  avatarUrl: undefined,
  isActive: true,
};

const mockAuthSession = {
  access_token: 'access_token',
  refresh_token: 'refresh_token',
  user: mockAuthUser,
};
const mockAuthResponse = { user: mockAuthUser };

const mockRegisterResult = {
  email: 'test@example.com',
  message: 'Verifique sua caixa de entrada para confirmar o e-mail',
};

const mockAuthService = {
  register: jest.fn().mockResolvedValue(mockRegisterResult),
  login: jest.fn().mockResolvedValue(mockAuthSession),
  refresh: jest.fn().mockResolvedValue(mockAuthSession),
  logout: jest.fn().mockResolvedValue(undefined),
  forgotPassword: jest.fn().mockResolvedValue({ message: 'Link enviado' }),
  resetPassword: jest
    .fn()
    .mockResolvedValue({ message: 'Senha atualizada com sucesso' }),
  verifyEmail: jest.fn().mockResolvedValue(mockAuthSession),
  resendConfirmation: jest
    .fn()
    .mockResolvedValue({ message: 'Link reenviado' }),
};

const mockConfigService = {
  get: jest.fn().mockImplementation((key: string, defaultValue?: string) => {
    if (key === 'NODE_ENV') return 'test';
    return defaultValue;
  }),
};

const mockResponse = {
  cookie: jest.fn(),
  clearCookie: jest.fn(),
};

const buildReq = (cookies: Record<string, string> = {}) =>
  ({ cookies }) as never;

describe('AuthController', () => {
  let controller: AuthController;
  let service: typeof mockAuthService;

  const cookieOptions = {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    service = module.get(AuthService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('register', () => {
    it('should delegate to service.register and NOT set any cookies', async () => {
      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
      };

      const result = await controller.register(dto);

      expect(service.register).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockRegisterResult);
      expect(mockResponse.cookie).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('should call service.login, set auth cookies, and return the result', async () => {
      const dto = { email: 'test@example.com', password: 'Password123' };

      const result = await controller.login(dto, mockResponse as never);

      expect(service.login).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockAuthResponse);
      expect(mockResponse.cookie).toHaveBeenCalledTimes(2);
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'auth-token',
        'access_token',
        { ...cookieOptions, maxAge: 60 * 60 * 1000 },
      );
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'auth-refresh-token',
        'refresh_token',
        { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 },
      );
    });
  });

  describe('refresh', () => {
    it('should read the refresh cookie, delegate to service.refresh, and set new cookies', async () => {
      const req = buildReq({ 'auth-refresh-token': 'old-refresh-token' });

      const result = await controller.refresh(req, mockResponse as never);

      expect(service.refresh).toHaveBeenCalledWith('old-refresh-token');
      expect(result).toEqual(mockAuthResponse);
      expect(mockResponse.cookie).toHaveBeenCalledTimes(2);
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'auth-token',
        'access_token',
        { ...cookieOptions, maxAge: 60 * 60 * 1000 },
      );
    });

    it('should pass an empty string when the refresh cookie is missing', async () => {
      const req = buildReq({});

      await controller.refresh(req, mockResponse as never);

      expect(service.refresh).toHaveBeenCalledWith('');
    });
  });

  describe('logout', () => {
    it('should revoke the cookie session and clear both auth cookies', async () => {
      const req = buildReq({
        'auth-token': 'access-token',
        'auth-refresh-token': 'refresh-token',
      });

      const result = await controller.logout(req, mockResponse as never);

      expect(service.logout).toHaveBeenCalledWith(
        'access-token',
        'refresh-token',
      );
      expect(result).toEqual({ message: 'Sessão encerrada' });
      expect(mockResponse.clearCookie).toHaveBeenCalledTimes(2);
      expect(mockResponse.clearCookie).toHaveBeenCalledWith(
        'auth-token',
        cookieOptions,
      );
      expect(mockResponse.clearCookie).toHaveBeenCalledWith(
        'auth-refresh-token',
        cookieOptions,
      );
    });

    it('should clear cookies even if the service rejects', async () => {
      service.logout.mockRejectedValueOnce(new Error('Auth unavailable'));

      await expect(
        controller.logout(buildReq({}), mockResponse as never),
      ).rejects.toThrow('Auth unavailable');

      expect(mockResponse.clearCookie).toHaveBeenCalledTimes(2);
    });
  });

  describe('forgotPassword', () => {
    it('should call service.forgotPassword with the email', async () => {
      const dto = { email: 'test@example.com' };

      const result = await controller.forgotPassword(dto);

      expect(service.forgotPassword).toHaveBeenCalledWith('test@example.com');
      expect(result).toEqual({ message: 'Link enviado' });
    });
  });

  describe('resetPassword', () => {
    it('should delegate to service.resetPassword', async () => {
      const dto = {
        email: 'test@example.com',
        token: 'recovery-otp',
        password: 'NewPassword123',
      };

      const result = await controller.resetPassword(dto);

      expect(service.resetPassword).toHaveBeenCalledWith(dto);
      expect(result).toEqual({ message: 'Senha atualizada com sucesso' });
    });
  });

  describe('verifyEmail', () => {
    it('should delegate to service.verifyEmail and set auth cookies', async () => {
      const dto = { email: 'test@example.com', token: 'email-otp' };

      const result = await controller.verifyEmail(dto, mockResponse as never);

      expect(service.verifyEmail).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockAuthResponse);
      expect(mockResponse.cookie).toHaveBeenCalledTimes(2);
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'auth-token',
        'access_token',
        { ...cookieOptions, maxAge: 60 * 60 * 1000 },
      );
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'auth-refresh-token',
        'refresh_token',
        { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 },
      );
    });
  });

  describe('resendConfirmation', () => {
    it('should delegate to service.resendConfirmation with the email', async () => {
      const dto = { email: 'test@example.com' };

      const result = await controller.resendConfirmation(dto);

      expect(service.resendConfirmation).toHaveBeenCalledWith(
        'test@example.com',
      );
      expect(result).toEqual({ message: 'Link reenviado' });
    });
  });
});
