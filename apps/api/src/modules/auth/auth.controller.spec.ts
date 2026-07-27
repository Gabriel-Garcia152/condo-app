import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UserRole } from '@condo-app/shared-types';

const mockAuthResponse = {
  access_token: 'mock_jwt_token',
  user: {
    id: '1',
    name: 'Test User',
    email: 'test@example.com',
    role: UserRole.RESIDENT,
    condominiumId: 'condo1',
    companyId: undefined,
  },
};

const mockAuthService = {
  register: jest.fn().mockResolvedValue(mockAuthResponse),
  login: jest.fn().mockResolvedValue(mockAuthResponse),
};

const mockConfigService = {
  get: jest.fn().mockImplementation((key: string, defaultValue?: string) => {
    if (key === 'JWT_EXPIRES_IN') return '7d';
    if (key === 'NODE_ENV') return 'test';
    return defaultValue;
  }),
};

const mockResponse = {
  cookie: jest.fn(),
  clearCookie: jest.fn(),
};

describe('AuthController', () => {
  let controller: AuthController;
  let service: typeof mockAuthService;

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
    it('should call AuthService.register, set cookie, and return the result', async () => {
      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        role: UserRole.RESIDENT,
        condominiumId: 'condo1',
      };

      const result = await controller.register(dto, mockResponse as never);

      expect(service.register).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockAuthResponse);
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'auth-token',
        'mock_jwt_token',
        expect.objectContaining({
          httpOnly: true,
          path: '/',
        }),
      );
    });
  });

  describe('login', () => {
    it('should call AuthService.login, set cookie, and return the result', async () => {
      const dto = {
        email: 'test@example.com',
        password: 'password123',
      };

      const result = await controller.login(dto, mockResponse as never);

      expect(service.login).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockAuthResponse);
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'auth-token',
        'mock_jwt_token',
        expect.objectContaining({
          httpOnly: true,
          path: '/',
        }),
      );
    });
  });

  describe('logout', () => {
    it('should clear cookie and return message', () => {
      const result = controller.logout(mockResponse as never);

      expect(result).toEqual({ message: 'Sessão encerrada' });
      expect(mockResponse.clearCookie).toHaveBeenCalledWith(
        'auth-token',
        expect.objectContaining({ httpOnly: true }),
      );
    });
  });
});
