import {
  Controller,
  Get,
  Post,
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
import { RatingService } from './rating.service';
import { CreateRatingDto } from './dto/create-rating.dto';
import { RatingResponseDto } from './dto/rating-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CondominiumRole, EffectiveRole } from '@condo-app/shared-types';

@ApiTags('ratings')
@Controller('request/:requestId/rating')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class RatingController {
  constructor(private readonly ratingService: RatingService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(CondominiumRole.RESIDENT, CondominiumRole.SYNDIC)
  @ApiOperation({
    summary:
      'Avalia o serviço (morador solicitante ou síndico, 1 por solicitação)',
  })
  @ApiResponse({ status: 201, type: RatingResponseDto })
  @HttpCode(HttpStatus.CREATED)
  rate(
    @Param('requestId') requestId: string,
    @Body() dto: CreateRatingDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RatingResponseDto> {
    return this.ratingService.rate(requestId, dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'Consulta a avaliação da solicitação (ou null)' })
  @ApiResponse({ status: 200, type: RatingResponseDto })
  findByRequest(
    @Param('requestId') requestId: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<RatingResponseDto | null> {
    return this.ratingService.findByRequest(requestId, user);
  }
}
