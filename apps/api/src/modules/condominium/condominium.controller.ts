import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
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
import { CondominiumService } from './condominium.service';
import { CreateCondominiumDto } from './dto/create-condominium.dto';
import { UpdateCondominiumDto } from './dto/update-condominium.dto';
import { CondominiumResponseDto } from './dto/condominium-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@condo-app/shared-types';

@ApiTags('condominium')
@Controller('condominium')
export class CondominiumController {
  constructor(private readonly condominiumService: CondominiumService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria um novo condomínio' })
  @ApiResponse({ status: 201, type: CondominiumResponseDto })
  create(
    @Body() createCondominiumDto: CreateCondominiumDto,
  ): Promise<CondominiumResponseDto> {
    return this.condominiumService.create(createCondominiumDto);
  }

  @Get()
  @ApiOperation({ summary: 'Lista todos os condomínios' })
  @ApiResponse({ status: 200, type: [CondominiumResponseDto] })
  findAll(): Promise<CondominiumResponseDto[]> {
    return this.condominiumService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Busca um condomínio pelo ID' })
  @ApiResponse({ status: 200, type: CondominiumResponseDto })
  findOne(@Param('id') id: string): Promise<CondominiumResponseDto> {
    return this.condominiumService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza um condomínio' })
  @ApiResponse({ status: 200, type: CondominiumResponseDto })
  update(
    @Param('id') id: string,
    @Body() updateCondominiumDto: UpdateCondominiumDto,
  ): Promise<CondominiumResponseDto> {
    return this.condominiumService.update(id, updateCondominiumDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove um condomínio' })
  @ApiResponse({ status: 204 })
  remove(@Param('id') id: string): Promise<void> {
    return this.condominiumService.remove(id);
  }
}
