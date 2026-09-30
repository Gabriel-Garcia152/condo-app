import { Test, TestingModule } from '@nestjs/testing';
import { CondominiumController } from './condominium.controller';
import { CondominiumService } from './condominium.service';
import { CondominiumRole, GlobalRole } from '@condo-app/shared-types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

const mockCondominiumResponse = {
  id: 'condo1',
  name: 'Residencial das Flores',
  address: 'Rua das Palmeiras, 123',
};

const mockCondominiumService = {
  create: jest.fn().mockResolvedValue(mockCondominiumResponse),
  findAll: jest.fn().mockResolvedValue([mockCondominiumResponse]),
  findOne: jest.fn().mockResolvedValue(mockCondominiumResponse),
  findDetails: jest
    .fn()
    .mockResolvedValue({ ...mockCondominiumResponse, cnpj: '12345678000195' }),
  join: jest.fn().mockResolvedValue({ status: 'PENDING' }),
  findMembers: jest.fn().mockResolvedValue([]),
  update: jest.fn().mockResolvedValue(mockCondominiumResponse),
  remove: jest.fn().mockResolvedValue(undefined),
};

describe('CondominiumController', () => {
  let controller: CondominiumController;
  let service: typeof mockCondominiumService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CondominiumController],
      providers: [
        { provide: CondominiumService, useValue: mockCondominiumService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<CondominiumController>(CondominiumController);
    service = module.get(CondominiumService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call CondominiumService.create and return the result', async () => {
      const dto = {
        name: 'Residencial das Flores',
        cnpj: '12345678000195',
        address: 'Rua das Palmeiras, 123',
      };
      const result = await controller.create(dto);
      expect(service.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockCondominiumResponse);
    });
  });

  describe('findAll', () => {
    it('should call CondominiumService.findAll with the filter and return the result', async () => {
      const result = await controller.findAll({ search: 'flores' });
      expect(service.findAll).toHaveBeenCalledWith({ search: 'flores' });
      expect(result).toEqual([mockCondominiumResponse]);
    });
  });

  describe('join', () => {
    it('should call CondominiumService.join and return the result', async () => {
      const user = {
        id: 'user1',
        role: CondominiumRole.RESIDENT,
        condominiumId: null,
      };
      const result = await controller.join('condo1', user);
      expect(service.join).toHaveBeenCalledWith('condo1', user);
      expect(result).toEqual({ status: 'PENDING' });
    });
  });

  describe('findMembers', () => {
    it('should call CondominiumService.findMembers with the filter', async () => {
      const user = {
        id: 'syndic1',
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
      };
      await controller.findMembers('condo1', { status: 'PENDING' }, user);
      expect(service.findMembers).toHaveBeenCalledWith(
        'condo1',
        'PENDING',
        user,
      );
    });
  });

  describe('findOne', () => {
    it('should call CondominiumService.findOne and return the result', async () => {
      const result = await controller.findOne('condo1');
      expect(service.findOne).toHaveBeenCalledWith('condo1');
      expect(result).toEqual(mockCondominiumResponse);
    });
  });

  describe('findDetails', () => {
    it('should call CondominiumService.findDetails with the user and return the result', async () => {
      const user = {
        id: 'admin1',
        role: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
        membershipStatus: undefined,
      };
      const result = await controller.findDetails('condo1', user);
      expect(service.findDetails).toHaveBeenCalledWith('condo1', user);
      expect(result).toHaveProperty('cnpj');
    });
  });

  describe('update', () => {
    it('should call CondominiumService.update with the user and return the result', async () => {
      const dto = { name: 'Novo Nome' };
      const user = {
        id: 'admin1',
        role: GlobalRole.PLATFORM_ADMIN,
        condominiumId: null,
        membershipStatus: undefined,
      };
      const result = await controller.update('condo1', dto, user);
      expect(service.update).toHaveBeenCalledWith('condo1', dto, user);
      expect(result).toEqual(mockCondominiumResponse);
    });
  });

  describe('remove', () => {
    it('should call CondominiumService.remove and return undefined', async () => {
      const result = await controller.remove('condo1');
      expect(service.remove).toHaveBeenCalledWith('condo1');
      expect(result).toBeUndefined();
    });
  });
});
