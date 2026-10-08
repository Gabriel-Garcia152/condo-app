import {
  Controller,
  Get,
  Post,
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
import { RestrictionService } from './restriction.service';
import { CreateRestrictionDto } from './dto/create-restriction.dto';
import { RestrictionResponseDto } from './dto/restriction-response.dto';
import { RestrictionTargetsDto } from './dto/restriction-targets-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
} from '@condo-app/shared-types';

@ApiTags('restrictions')
@Controller('condominium/:id/restrictions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(CondominiumRole.SYNDIC, GlobalRole.PLATFORM_ADMIN)
@ApiBearerAuth()
export class RestrictionController {
  constructor(private readonly restrictionService: RestrictionService) {}

  @Get('targets')
  @ApiOperation({
    summary:
      'Lista os alvos de bloqueio (prestadores e empresas) do condomínio',
  })
  @ApiResponse({ status: 200, type: RestrictionTargetsDto })
  findTargets(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RestrictionTargetsDto> {
    return this.restrictionService.findTargets(id, user);
  }

  @Get()
  @ApiOperation({ summary: 'Lista bloqueios do condomínio' })
  @ApiResponse({ status: 200, type: [RestrictionResponseDto] })
  findByCondominium(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RestrictionResponseDto[]> {
    return this.restrictionService.findByCondominium(id, user);
  }

  @Post()
  @ApiOperation({
    summary: 'Bloqueia um prestador OU uma empresa neste condomínio',
  })
  @ApiResponse({ status: 201, type: RestrictionResponseDto })
  create(
    @Param('id') id: string,
    @Body() dto: CreateRestrictionDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RestrictionResponseDto> {
    return this.restrictionService.create(id, dto, user);
  }

  @Delete(':restrictionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove um bloqueio' })
  @ApiResponse({ status: 204 })
  remove(
    @Param('id') id: string,
    @Param('restrictionId') restrictionId: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<void> {
    return this.restrictionService.remove(id, restrictionId, user);
  }
}
