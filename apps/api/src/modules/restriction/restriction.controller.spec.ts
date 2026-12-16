import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
} from '@condo-app/shared-types';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RestrictionController } from './restriction.controller';
import { RestrictionService } from './restriction.service';

const syndic: {
  id: string;
  role: EffectiveRole;
  condominiumId: string | null;
} = {
  id: 'syndic1',
  role: CondominiumRole.SYNDIC,
  condominiumId: 'condo1',
};

const restrictionResponse = {
  id: 'restriction1',
  condominiumId: 'condo1',
  workerId: 'worker1',
  companyId: null,
  reason: 'Atrasos',
  createdAt: new Date(),
};

const targetsResponse = {
  workers: [],
  companies: [],
};

const mockRestrictionService = {
  findTargets: jest.fn().mockResolvedValue(targetsResponse),
  findByCondominium: jest.fn().mockResolvedValue([restrictionResponse]),
  create: jest.fn().mockResolvedValue(restrictionResponse),
  remove: jest.fn().mockResolvedValue(undefined),
};

describe('RestrictionController', () => {
  let controller: RestrictionController;
  let service: typeof mockRestrictionService;
  let reflector: Reflector;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RestrictionController],
      providers: [
        { provide: RestrictionService, useValue: mockRestrictionService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<RestrictionController>(RestrictionController);
    service = module.get(RestrictionService);
    reflector = new Reflector();

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('lists restriction targets', async () => {
    await expect(controller.findTargets('condo1', syndic)).resolves.toEqual(
      targetsResponse,
    );
    expect(service.findTargets).toHaveBeenCalledWith('condo1', syndic);
  });

  it('lists condominium restrictions', async () => {
    await expect(
      controller.findByCondominium('condo1', syndic),
    ).resolves.toEqual([restrictionResponse]);
    expect(service.findByCondominium).toHaveBeenCalledWith('condo1', syndic);
  });

  it('creates a restriction', async () => {
    const dto = { workerId: 'worker1', reason: 'Atrasos' };

    await expect(controller.create('condo1', dto, syndic)).resolves.toEqual(
      restrictionResponse,
    );
    expect(service.create).toHaveBeenCalledWith('condo1', dto, syndic);
  });

  it('removes a restriction', async () => {
    await expect(
      controller.remove('condo1', 'restriction1', syndic),
    ).resolves.toBeUndefined();
    expect(service.remove).toHaveBeenCalledWith(
      'condo1',
      'restriction1',
      syndic,
    );
  });

  it('declares the expected roles on the controller', () => {
    expect(reflector.get(ROLES_KEY, RestrictionController)).toEqual([
      CondominiumRole.SYNDIC,
      GlobalRole.PLATFORM_ADMIN,
    ]);
  });
});
