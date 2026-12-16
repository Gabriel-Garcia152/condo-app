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
import { BudgetController } from './budget.controller';
import { BudgetService } from './budget.service';

const worker: {
  id: string;
  role: EffectiveRole;
  condominiumId: string | null;
} = {
  id: 'worker1',
  role: GlobalRole.WORKER,
  condominiumId: null,
};

const syndic: {
  id: string;
  role: EffectiveRole;
  condominiumId: string | null;
} = {
  id: 'syndic1',
  role: CondominiumRole.SYNDIC,
  condominiumId: 'condo1',
};

const budgetResponse = {
  id: 'budget1',
  price: 450,
  estimatedDays: 3,
  startDate: null,
  description: 'Mão de obra',
  status: 'SUBMITTED',
  createdAt: new Date(),
  requestId: 'request1',
  workerId: 'worker1',
};

const mockBudgetService = {
  create: jest.fn().mockResolvedValue(budgetResponse),
  findByRequest: jest.fn().mockResolvedValue([budgetResponse]),
  approve: jest.fn().mockResolvedValue(undefined),
  update: jest.fn().mockResolvedValue(budgetResponse),
  remove: jest.fn().mockResolvedValue(undefined),
};

type BudgetRoute = 'create' | 'findByRequest' | 'approve' | 'update' | 'remove';
const routeMethod = (name: BudgetRoute) =>
  Object.getOwnPropertyDescriptor(BudgetController.prototype, name)
    ?.value as () => unknown;

describe('BudgetController', () => {
  let controller: BudgetController;
  let service: typeof mockBudgetService;
  let reflector: Reflector;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BudgetController],
      providers: [{ provide: BudgetService, useValue: mockBudgetService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<BudgetController>(BudgetController);
    service = module.get(BudgetService);
    reflector = new Reflector();

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('creates a budget for a request', async () => {
    const dto = {
      price: 450,
      estimatedDays: 3,
      description: 'Mão de obra',
    };

    await expect(controller.create('request1', dto, worker)).resolves.toEqual(
      budgetResponse,
    );
    expect(service.create).toHaveBeenCalledWith('request1', dto, worker);
  });

  it('lists budgets visible to the user', async () => {
    await expect(controller.findByRequest('request1', syndic)).resolves.toEqual(
      [budgetResponse],
    );
    expect(service.findByRequest).toHaveBeenCalledWith('request1', syndic);
  });

  it('approves a budget', async () => {
    await expect(
      controller.approve('request1', 'budget1', syndic),
    ).resolves.toBeUndefined();
    expect(service.approve).toHaveBeenCalledWith('request1', 'budget1', syndic);
  });

  it('updates a budget', async () => {
    const dto = { price: 480 };

    await expect(controller.update('budget1', dto, worker)).resolves.toEqual(
      budgetResponse,
    );
    expect(service.update).toHaveBeenCalledWith('budget1', dto, worker);
  });

  it('removes a budget', async () => {
    await expect(controller.remove('budget1', worker)).resolves.toBeUndefined();
    expect(service.remove).toHaveBeenCalledWith('budget1', worker);
  });

  it('declares the expected roles on each route', () => {
    expect(reflector.get(ROLES_KEY, routeMethod('create'))).toEqual([
      GlobalRole.WORKER,
    ]);
    expect(
      reflector.get(ROLES_KEY, routeMethod('findByRequest')),
    ).toBeUndefined();
    expect(reflector.get(ROLES_KEY, routeMethod('approve'))).toEqual([
      CondominiumRole.SYNDIC,
      GlobalRole.PLATFORM_ADMIN,
    ]);
    expect(reflector.get(ROLES_KEY, routeMethod('update'))).toEqual([
      GlobalRole.WORKER,
    ]);
    expect(reflector.get(ROLES_KEY, routeMethod('remove'))).toEqual([
      GlobalRole.WORKER,
    ]);
  });
});
