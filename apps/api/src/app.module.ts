import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './modules/users/users.module';
import { CondominiumModule } from './modules/condominium/condominium.module';
import { RequestModule } from './modules/request/request.module';
import { AuthModule } from './modules/auth/auth.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { StorageModule } from './modules/storage/storage.module';
import { AttachmentModule } from './modules/attachment/attachment.module';
import { BudgetModule } from './modules/budget/budget.module';
import { RatingModule } from './modules/rating/rating.module';
import { RestrictionModule } from './modules/restriction/restriction.module';
import { CompanyModule } from './modules/company/company.module';
import { MetricsModule } from './modules/metrics/metrics.module';

function envNumber(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: envNumber('THROTTLE_SHORT_TTL_MS', 1000),
        limit: envNumber('THROTTLE_SHORT_LIMIT', 3),
      },
      {
        name: 'long',
        ttl: envNumber('THROTTLE_LONG_TTL_MS', 60000),
        limit: envNumber('THROTTLE_LONG_LIMIT', 20),
      },
    ]),
    PrismaModule,
    StorageModule,
    AuthModule,
    UsersModule,
    CondominiumModule,
    RequestModule,
    AttachmentModule,
    BudgetModule,
    RatingModule,
    RestrictionModule,
    CompanyModule,
    MetricsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
