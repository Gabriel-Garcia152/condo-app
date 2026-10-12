import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CondominiumService } from './condominium.service';
import { CreateCondominiumDto } from './dto/create-condominium.dto';
import { UpdateCondominiumDto } from './dto/update-condominium.dto';
import { FilterCondominiumDto } from './dto/filter-condominium.dto';
import { FindMembersDto } from './dto/find-members.dto';
import { CondominiumResponseDto } from './dto/condominium-response.dto';
import { JoinCondominiumResponseDto } from './dto/join-condominium-response.dto';
import { MemberResponseDto } from './dto/member-response.dto';
import { DashboardStatsDto } from './dto/dashboard-stats.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
  MembershipStatus,
} from '@condo-app/shared-types';

@ApiTags('condominium')
@Controller('condominium')
export class CondominiumController {
  constructor(private readonly condominiumService: CondominiumService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria um novo condomínio' })
  @ApiResponse({ status: 201, type: CondominiumResponseDto })
  create(
    @Body() createCondominiumDto: CreateCondominiumDto,
  ): Promise<CondominiumResponseDto> {
    return this.condominiumService.create(createCondominiumDto);
  }

  @Get()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary: 'Lista condomínios, com busca por nome ou endereço',
  })
  @ApiResponse({ status: 200, type: [CondominiumResponseDto] })
  findAll(
    @Query() filter: FilterCondominiumDto,
  ): Promise<CondominiumResponseDto[]> {
    return this.condominiumService.findAll(filter);
  }

  @Get(':id/members')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista membros (e candidatos) de um condomínio' })
  @ApiResponse({ status: 200, type: [MemberResponseDto] })
  findMembers(
    @Param('id') id: string,
    @Query() filter: FindMembersDto,
    @CurrentUser()
    user: {
      id: string;
      role: EffectiveRole;
      condominiumId: string | null;
    },
  ): Promise<MemberResponseDto[]> {
    return this.condominiumService.findMembers(id, filter.status, user);
  }

  @Get(':id/stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Estatísticas de solicitações e usuários de um condomínio',
  })
  @ApiResponse({ status: 200, type: DashboardStatsDto })
  getStats(
    @Param('id') id: string,
    @CurrentUser()
    user: {
      id: string;
      role: EffectiveRole;
      condominiumId: string | null;
    },
  ): Promise<DashboardStatsDto> {
    return this.condominiumService.getStats(id, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Busca um condomínio pelo ID' })
  @ApiResponse({ status: 200, type: CondominiumResponseDto })
  findOne(@Param('id') id: string): Promise<CondominiumResponseDto> {
    return this.condominiumService.findOne(id);
  }

  @Get(':id/details')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Detalhes completos do condomínio, incluindo o CNPJ',
  })
  @ApiResponse({ status: 200, type: CondominiumResponseDto })
  findDetails(
    @Param('id') id: string,
    @CurrentUser()
    user: {
      id: string;
      role: EffectiveRole;
      condominiumId: string | null;
      membershipStatus?: MembershipStatus;
    },
  ): Promise<CondominiumResponseDto> {
    return this.condominiumService.findDetails(id, user);
  }

  @Post(':id/join')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Solicita entrada em um condomínio (lista de espera)',
  })
  @ApiResponse({ status: 201, type: JoinCondominiumResponseDto })
  join(
    @Param('id') id: string,
    @CurrentUser()
    user: {
      id: string;
      role: EffectiveRole;
      condominiumId: string | null;
    },
  ): Promise<JoinCondominiumResponseDto> {
    return this.condominiumService.join(id, user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza um condomínio' })
  @ApiResponse({ status: 200, type: CondominiumResponseDto })
  update(
    @Param('id') id: string,
    @Body() updateCondominiumDto: UpdateCondominiumDto,
    @CurrentUser()
    user: {
      id: string;
      role: EffectiveRole;
      condominiumId: string | null;
      membershipStatus?: MembershipStatus;
    },
  ): Promise<CondominiumResponseDto> {
    return this.condominiumService.update(id, updateCondominiumDto, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove um condomínio' })
  @ApiResponse({ status: 204 })
  remove(@Param('id') id: string): Promise<void> {
    return this.condominiumService.remove(id);
  }
}
