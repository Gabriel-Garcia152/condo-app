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
import { RequestService } from './request.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { FilterRequestDto } from './dto/filter-request.dto';
import { RequestResponseDto } from './dto/request-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
} from '@condo-app/shared-types';

@ApiTags('request')
@Controller('request')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class RequestController {
  constructor(private readonly requestService: RequestService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(
    CondominiumRole.RESIDENT,
    CondominiumRole.SYNDIC,
    GlobalRole.PLATFORM_ADMIN,
  )
  @ApiOperation({ summary: 'Abre uma nova solicitação' })
  @ApiResponse({ status: 201, type: RequestResponseDto })
  create(
    @Body() dto: CreateRequestDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RequestResponseDto> {
    return this.requestService.create(dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'Lista solicitações com filtros' })
  @ApiResponse({ status: 200, type: [RequestResponseDto] })
  findAll(
    @Query() filter: FilterRequestDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RequestResponseDto[]> {
    return this.requestService.findAll(filter, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Busca uma solicitação pelo ID' })
  @ApiResponse({ status: 200, type: RequestResponseDto })
  findOne(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RequestResponseDto> {
    return this.requestService.findOne(id, user);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(
    CondominiumRole.RESIDENT,
    CondominiumRole.SYNDIC,
    GlobalRole.PLATFORM_ADMIN,
  )
  @ApiOperation({ summary: 'Atualiza dados de uma solicitação' })
  @ApiResponse({ status: 200, type: RequestResponseDto })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateRequestDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RequestResponseDto> {
    return this.requestService.update(id, dto, user);
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC, GlobalRole.WORKER)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Transiciona o status de uma solicitação' })
  @ApiResponse({ status: 200, type: RequestResponseDto })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RequestResponseDto> {
    return this.requestService.updateStatus(id, dto, user);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove uma solicitação' })
  @ApiResponse({ status: 204 })
  remove(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<void> {
    return this.requestService.remove(id, user);
  }
}
