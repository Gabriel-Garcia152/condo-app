import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { CondominiumRole, GlobalRole } from '@condo-app/shared-types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

const mockUserResponse = {
  id: '1',
  name: 'Test User',
  email: 'test@example.com',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
  companyId: undefined,
  avatarUrl: undefined,
};

const mockUsersService = {
  create: jest.fn().mockResolvedValue(mockUserResponse),
  findAll: jest.fn().mockResolvedValue([mockUserResponse]),
  findOne: jest.fn().mockResolvedValue(mockUserResponse),
  update: jest.fn().mockResolvedValue(mockUserResponse),
  updateAccess: jest.fn().mockResolvedValue(mockUserResponse),
  remove: jest.fn().mockResolvedValue(undefined),
  updateAvatar: jest.fn().mockResolvedValue(mockUserResponse),
};

describe('UsersController', () => {
  let controller: UsersController;
  let service: typeof mockUsersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: mockUsersService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<UsersController>(UsersController);
    service = module.get(UsersService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call UsersService.create and return the result', async () => {
      const dto = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'password',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
      };
      const result = await controller.create(dto);
      expect(service.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockUserResponse);
    });
  });

  describe('findAll', () => {
    it('should call UsersService.findAll with filter and current user', async () => {
      const filterDto = { role: CondominiumRole.RESIDENT };
      const user = {
        id: 'admin1',
        role: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
      };
      const result = await controller.findAll(filterDto, user);
      expect(service.findAll).toHaveBeenCalledWith(filterDto, user);
      expect(result).toEqual([mockUserResponse]);
    });
  });

  describe('getMe', () => {
    it('should call UsersService.findOne with the current user id', async () => {
      const result = await controller.getMe({ id: '1' });
      expect(service.findOne).toHaveBeenCalledWith('1');
      expect(result).toEqual(mockUserResponse);
    });
  });

  describe('findOne', () => {
    it('should call UsersService.findOne with id and current user', async () => {
      const user = {
        id: 'admin1',
        role: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
      };
      const result = await controller.findOne('1', user);
      expect(service.findOne).toHaveBeenCalledWith('1', user);
      expect(result).toEqual(mockUserResponse);
    });
  });

  describe('update', () => {
    it('should call UsersService.update and return the result', async () => {
      const dto = { name: 'New Name' };
      const result = await controller.update('1', dto);
      expect(service.update).toHaveBeenCalledWith('1', dto);
      expect(result).toEqual(mockUserResponse);
    });
  });

  describe('updateAccess', () => {
    it('should call UsersService.updateAccess with dto and current user', async () => {
      const dto = { status: 'APPROVED' as const, condominiumId: 'condo1' };
      const user = {
        id: 'syndic1',
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
      };
      const result = await controller.updateAccess('1', dto, user);
      expect(service.updateAccess).toHaveBeenCalledWith('1', dto, user);
      expect(result).toEqual(mockUserResponse);
    });
  });

  describe('remove', () => {
    it('should call UsersService.remove and return undefined', async () => {
      const result = await controller.remove('1');
      expect(service.remove).toHaveBeenCalledWith('1');
      expect(result).toBeUndefined();
    });
  });

  describe('uploadAvatar', () => {
    it('should call UsersService.updateAvatar with file and user id', async () => {
      const mockFile = {
        buffer: Buffer.from('test'),
        originalname: 'avatar.jpg',
        mimetype: 'image/jpeg',
        size: 1024,
      } as Express.Multer.File;

      const result = await controller.uploadAvatar(mockFile, { id: '1' });
      expect(service.updateAvatar).toHaveBeenCalledWith('1', mockFile);
      expect(result).toEqual(mockUserResponse);
    });
  });
});
