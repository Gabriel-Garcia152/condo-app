import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AppService } from './app.service';
import { PrismaService } from './modules/prisma/prisma.service';

@ApiTags('health')
@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health/live')
  @ApiOperation({ summary: 'Liveness: verifica se o processo está ativo' })
  @ApiResponse({ status: 200, description: 'Processo ativo' })
  liveness() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('health')
  @Get('health/ready')
  @ApiOperation({
    summary: 'Readiness: verifica conectividade com o banco de dados',
  })
  @ApiResponse({
    status: 200,
    description: 'Aplicação pronta para receber tráfego',
  })
  @ApiResponse({ status: 503, description: 'Aplicação ainda não pronta' })
  async readiness(@Res({ passthrough: true }) res: Response) {
    const checks: Record<string, string> = {};

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      checks.database = 'ok';
    } catch {
      checks.database = 'error';
    }

    const isReady = Object.values(checks).every((value) => value === 'ok');

    if (!isReady) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }

    return {
      status: isReady ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      checks,
    };
  }
}
