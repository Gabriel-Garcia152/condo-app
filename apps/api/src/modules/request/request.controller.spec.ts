import { Test, TestingModule } from '@nestjs/testing';
import { RequestController } from './request.controller';
import { RequestService } from './request.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CondominiumRole } from '@condo-app/shared-types';

const mockUser = {
  id: 'user1',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
};

const mockRequestResponse = {
  id: 'req1',
  title: 'Vazamento na pia',
  description: 'Pia vazando',
  area: 'HYDRAULIC',
  status: 'OPEN',
  createdAt: new Date(),
  updatedAt: new Date(),
  requesterId: 'user1',
  condominiumId: 'condo1',
  history: [],
};

const mockRequestService = {
  create: jest.fn().mockResolvedValue(mockRequestResponse),
  findAll: jest.fn().mockResolvedValue([mockRequestResponse]),
  findOne: jest.fn().mockResolvedValue(mockRequestResponse),
  update: jest.fn().mockResolvedValue(mockRequestResponse),
  updateStatus: jest.fn().mockResolvedValue(mockRequestResponse),
  remove: jest.fn().mockResolvedValue(undefined),
};

describe('RequestController', () => {
  let controller: RequestController;
  let service: typeof mockRequestService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RequestController],
      providers: [{ provide: RequestService, useValue: mockRequestService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<RequestController>(RequestController);
    service = module.get(RequestService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call RequestService.create with dto and user', async () => {
      const dto = {
        title: 'Vazamento na pia',
        description: 'Pia vazando',
        area: 'HYDRAULIC' as const,
        condominiumId: 'condo1',
      };
      const result = await controller.create(dto, mockUser);
      expect(service.create).toHaveBeenCalledWith(dto, mockUser);
      expect(result).toEqual(mockRequestResponse);
    });
  });

  describe('findAll', () => {
    it('should call RequestService.findAll with filter and user', async () => {
      const filter = { status: 'OPEN' as const };
      const result = await controller.findAll(filter, mockUser);
      expect(service.findAll).toHaveBeenCalledWith(filter, mockUser);
      expect(result).toEqual([mockRequestResponse]);
    });
  });

  describe('findOne', () => {
    it('should call RequestService.findOne with id and user', async () => {
      const result = await controller.findOne('req1', mockUser);
      expect(service.findOne).toHaveBeenCalledWith('req1', mockUser);
      expect(result).toEqual(mockRequestResponse);
    });
  });

  describe('update', () => {
    it('should call RequestService.update with id, dto and user', async () => {
      const dto = { title: 'Novo título' };
      const result = await controller.update('req1', dto, mockUser);
      expect(service.update).toHaveBeenCalledWith('req1', dto, mockUser);
      expect(result).toEqual(mockRequestResponse);
    });
  });

  describe('updateStatus', () => {
    it('should call RequestService.updateStatus with id, dto and user', async () => {
      const syndicUser = {
        id: 'syndic1',
        role: CondominiumRole.SYNDIC,
        condominiumId: 'condo1',
      };
      const dto = { status: 'PENDING' as const, comment: 'Aprovado' };
      const result = await controller.updateStatus('req1', dto, syndicUser);
      expect(service.updateStatus).toHaveBeenCalledWith(
        'req1',
        dto,
        syndicUser,
      );
      expect(result).toEqual(mockRequestResponse);
    });
  });

  describe('remove', () => {
    it('should call RequestService.remove with id and user', async () => {
      const result = await controller.remove('req1', mockUser);
      expect(service.remove).toHaveBeenCalledWith('req1', mockUser);
      expect(result).toBeUndefined();
    });
  });
});
