import { Test, TestingModule } from '@nestjs/testing';
import { CondominiumController } from './condominium.controller';
import { CondominiumService } from './condominium.service';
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
    it('should call CondominiumService.findAll and return the result', async () => {
      const result = await controller.findAll();
      expect(service.findAll).toHaveBeenCalled();
      expect(result).toEqual([mockCondominiumResponse]);
    });
  });

  describe('findOne', () => {
    it('should call CondominiumService.findOne and return the result', async () => {
      const result = await controller.findOne('condo1');
      expect(service.findOne).toHaveBeenCalledWith('condo1');
      expect(result).toEqual(mockCondominiumResponse);
    });
  });

  describe('update', () => {
    it('should call CondominiumService.update and return the result', async () => {
      const dto = { name: 'Novo Nome' };
      const result = await controller.update('condo1', dto);
      expect(service.update).toHaveBeenCalledWith('condo1', dto);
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
