import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RequestStatus } from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';

const STALE_DAYS = Number(process.env.STALE_REQUEST_DAYS) || 30;

@Injectable()
export class StaleRequestCleanupService {
  private readonly logger = new Logger(StaleRequestCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async handleStaleRequests(): Promise<void> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - STALE_DAYS);

    const result = await this.prisma.request.updateMany({
      where: {
        status: RequestStatus.OPEN,
        createdAt: { lt: cutoff },
      },
      data: {
        status: RequestStatus.CANCELED,
      },
    });

    if (result.count > 0) {
      this.logger.log(
        JSON.stringify({
          event: 'STALE_REQUESTS_CLEANUP',
          closedCount: result.count,
          cutoffDate: cutoff.toISOString(),
          staleDays: STALE_DAYS,
          timestamp: new Date().toISOString(),
        }),
      );
    }
  }
}
