import { Test, TestingModule } from '@nestjs/testing';
import { CondominiumService } from './condominium.service';

import { PrismaService } from '../prisma/prisma.service';

describe('CondominiumService', () => {
  let service: CondominiumService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CondominiumService,
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    service = module.get<CondominiumService>(CondominiumService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
