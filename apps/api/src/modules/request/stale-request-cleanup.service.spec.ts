import { Test, TestingModule } from '@nestjs/testing';
import { StaleRequestCleanupService } from './stale-request-cleanup.service';
import { PrismaService } from '../prisma/prisma.service';
import { RequestStatus } from '@condo-app/shared-types';

describe('StaleRequestCleanupService', () => {
  let service: StaleRequestCleanupService;
  let prisma: { request: { updateMany: jest.Mock } };

  beforeEach(async () => {
    prisma = { request: { updateMany: jest.fn() } };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaleRequestCleanupService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(StaleRequestCleanupService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('cancels stale OPEN requests older than the cutoff', async () => {
    prisma.request.updateMany.mockResolvedValue({ count: 3 });

    await service.handleStaleRequests();

    expect(prisma.request.updateMany).toHaveBeenCalledTimes(1);
    const [updateArgs] = prisma.request.updateMany.mock.calls[0] as [
      {
        where: { status: RequestStatus; createdAt: { lt: Date } };
        data: { status: RequestStatus };
      },
    ];
    expect(updateArgs.where.status).toBe(RequestStatus.OPEN);
    expect(updateArgs.where.createdAt.lt).toBeInstanceOf(Date);
    expect(updateArgs.data.status).toBe(RequestStatus.CANCELED);
  });

  it('does not log when there are no stale requests', async () => {
    prisma.request.updateMany.mockResolvedValue({ count: 0 });
    const logSpy = jest.spyOn(service['logger'], 'log');

    await service.handleStaleRequests();

    expect(logSpy).not.toHaveBeenCalled();
  });

  it('logs the cleanup result when requests are updated', async () => {
    prisma.request.updateMany.mockResolvedValue({ count: 2 });
    const logSpy = jest.spyOn(service['logger'], 'log');

    await service.handleStaleRequests();

    expect(logSpy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(logSpy.mock.calls[0][0])) as {
      event: string;
      closedCount: number;
    };
    expect(payload.event).toBe('STALE_REQUESTS_CLEANUP');
    expect(payload.closedCount).toBe(2);
  });
});
