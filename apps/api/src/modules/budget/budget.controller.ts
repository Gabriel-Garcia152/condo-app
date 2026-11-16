import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { BudgetService } from './budget.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { BudgetResponseDto } from './dto/budget-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
} from '@condo-app/shared-types';

@ApiTags('budgets')
@Controller()
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class BudgetController {
  constructor(private readonly budgetService: BudgetService) {}

  @Post('request/:requestId/budgets')
  @UseGuards(RolesGuard)
  @Roles(GlobalRole.WORKER)
  @ApiOperation({ summary: 'Envia um orçamento para a solicitação' })
  @ApiResponse({ status: 201, type: BudgetResponseDto })
  create(
    @Param('requestId') requestId: string,
    @Body() dto: CreateBudgetDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<BudgetResponseDto> {
    return this.budgetService.create(requestId, dto, user);
  }

  @Get('request/:requestId/budgets')
  @ApiOperation({
    summary: 'Lista orçamentos conforme a visibilidade do perfil',
  })
  @ApiResponse({ status: 200, type: [BudgetResponseDto] })
  findByRequest(
    @Param('requestId') requestId: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<BudgetResponseDto[]> {
    return this.budgetService.findByRequest(requestId, user);
  }

  @Post('request/:requestId/budgets/:budgetId/approve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles(CondominiumRole.SYNDIC, GlobalRole.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Aprova um orçamento e atribui o prestador' })
  @ApiResponse({ status: 200 })
  approve(
    @Param('requestId') requestId: string,
    @Param('budgetId') budgetId: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<void> {
    return this.budgetService.approve(requestId, budgetId, user);
  }

  @Patch('budgets/:id')
  @UseGuards(RolesGuard)
  @Roles(GlobalRole.WORKER)
  @ApiOperation({ summary: 'Atualiza a própria proposta enquanto BUDGETING' })
  @ApiResponse({ status: 200, type: BudgetResponseDto })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBudgetDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<BudgetResponseDto> {
    return this.budgetService.update(id, dto, user);
  }

  @Delete('budgets/:id')
  @UseGuards(RolesGuard)
  @Roles(GlobalRole.WORKER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Retira a própria proposta enquanto BUDGETING' })
  @ApiResponse({ status: 204 })
  remove(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<void> {
    return this.budgetService.remove(id, user);
  }
}
