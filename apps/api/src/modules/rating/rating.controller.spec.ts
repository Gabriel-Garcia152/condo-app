import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { CondominiumRole, EffectiveRole } from '@condo-app/shared-types';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RatingController } from './rating.controller';
import { RatingService } from './rating.service';

const resident: {
  id: string;
  role: EffectiveRole;
  condominiumId: string | null;
} = {
  id: 'resident1',
  role: CondominiumRole.RESIDENT,
  condominiumId: 'condo1',
};

const ratingResponse = {
  id: 'rating1',
  score: 5,
  comment: 'Excelente',
  createdAt: new Date(),
  requestId: 'request1',
  workerId: 'worker1',
  authorId: 'resident1',
  authorRole: CondominiumRole.RESIDENT,
};

const mockRatingService = {
  rate: jest.fn().mockResolvedValue(ratingResponse),
  findByRequest: jest.fn().mockResolvedValue(ratingResponse),
};

type RatingRoute = 'rate' | 'findByRequest';
const routeMethod = (name: RatingRoute) =>
  Object.getOwnPropertyDescriptor(RatingController.prototype, name)
    ?.value as () => unknown;

describe('RatingController', () => {
  let controller: RatingController;
  let service: typeof mockRatingService;
  let reflector: Reflector;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RatingController],
      providers: [{ provide: RatingService, useValue: mockRatingService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<RatingController>(RatingController);
    service = module.get(RatingService);
    reflector = new Reflector();

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('rates a request', async () => {
    const dto = { score: 5, comment: 'Excelente' };

    await expect(controller.rate('request1', dto, resident)).resolves.toEqual(
      ratingResponse,
    );
    expect(service.rate).toHaveBeenCalledWith('request1', dto, resident);
  });

  it('finds the rating of a request', async () => {
    await expect(
      controller.findByRequest('request1', resident),
    ).resolves.toEqual(ratingResponse);
    expect(service.findByRequest).toHaveBeenCalledWith('request1', resident);
  });

  it('declares the expected roles on each route', () => {
    expect(reflector.get(ROLES_KEY, routeMethod('rate'))).toEqual([
      CondominiumRole.RESIDENT,
      CondominiumRole.SYNDIC,
    ]);
    expect(
      reflector.get(ROLES_KEY, routeMethod('findByRequest')),
    ).toBeUndefined();
  });
});
