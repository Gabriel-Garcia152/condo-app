import { Test, TestingModule } from '@nestjs/testing';
import { CompanyController } from './company.controller';
import { CompanyService } from './company.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

const mockCompanyResponse = {
  id: 'comp1',
  name: 'Alfa Manutenção',
  cnpj: '12345678000190',
};

const mockCompanyService = {
  create: jest.fn().mockResolvedValue(mockCompanyResponse),
  findAll: jest.fn().mockResolvedValue([mockCompanyResponse]),
  update: jest.fn().mockResolvedValue(mockCompanyResponse),
};

describe('CompanyController', () => {
  let controller: CompanyController;
  let service: typeof mockCompanyService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CompanyController],
      providers: [{ provide: CompanyService, useValue: mockCompanyService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<CompanyController>(CompanyController);
    service = module.get(CompanyService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call CompanyService.create and return the result', async () => {
      const dto = { name: 'Alfa Manutenção', cnpj: '12345678000190' };
      const result = await controller.create(dto);
      expect(service.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockCompanyResponse);
    });
  });

  describe('findAll', () => {
    it('should call CompanyService.findAll with the filter and return the result', async () => {
      const result = await controller.findAll({ search: 'alfa' });
      expect(service.findAll).toHaveBeenCalledWith({ search: 'alfa' });
      expect(result).toEqual([mockCompanyResponse]);
    });
  });

  describe('update', () => {
    it('should call CompanyService.update and return the result', async () => {
      const dto = { name: 'Alfa Soluções' };
      const result = await controller.update('comp1', dto);
      expect(service.update).toHaveBeenCalledWith('comp1', dto);
      expect(result).toEqual(mockCompanyResponse);
    });
  });
});
