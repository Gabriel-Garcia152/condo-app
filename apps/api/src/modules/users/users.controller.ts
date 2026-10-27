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
  UseInterceptors,
  UploadedFile,
  HttpCode,
  HttpStatus,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserAccessDto } from './dto/update-user-access.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import {
  UserResponseDto,
  UserMembershipSummaryDto,
} from './dto/user-response.dto';
import { SwitchCondominiumDto } from './dto/switch-condominium.dto';
import { UserProspectResponseDto } from './dto/user-prospect-response.dto';
import { FilterUsersDto } from './dto/filter-user.dto';
import { CreateUserMembershipDto } from './dto/create-user-membership.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
} from '@condo-app/shared-types';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria um novo usuário' })
  @ApiResponse({ status: 201, type: UserResponseDto })
  create(@Body() createUserDto: CreateUserDto): Promise<UserResponseDto> {
    return this.usersService.create(createUserDto);
  }

  @Get('me/condominiums')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lista os condomínios do usuário atual',
    description:
      'Vínculos aprovados, para popular o switcher de condomínio ativo.',
  })
  @ApiResponse({ status: 200, type: [UserMembershipSummaryDto] })
  findMyCondominiums(
    @CurrentUser() user: { id: string },
  ): Promise<UserMembershipSummaryDto[]> {
    return this.usersService.findMyCondominiums(user.id);
  }

  @Patch('me/active-condominium')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Troca o condomínio ativo do usuário atual' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  @ApiResponse({ status: 403, description: 'Vínculo não aprovado' })
  @ApiResponse({ status: 404, description: 'Sem vínculo com o condomínio' })
  switchCondominium(
    @CurrentUser() user: { id: string },
    @Body() dto: SwitchCondominiumDto,
  ): Promise<UserResponseDto> {
    return this.usersService.switchCondominium(user.id, dto.condominiumId);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista usuários com filtros' })
  @ApiResponse({ status: 200, type: [UserResponseDto] })
  findAll(
    @Query() filterDto: FilterUsersDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<UserResponseDto[]> {
    return this.usersService.findAll(filterDto, user);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retorna o usuário autenticado' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  getMe(@CurrentUser() user: { id: string }): Promise<UserResponseDto> {
    return this.usersService.findOne(user.id);
  }

  @Get(':id/avatar')
  @UseGuards(JwtAuthGuard)
  @Throttle({
    short: { limit: 30, ttl: 1000 },
    long: { limit: 120, ttl: 60000 },
  })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Acessa o avatar por link temporário' })
  async getAvatar(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
    @Res() response: Response,
  ): Promise<void> {
    const url = await this.usersService.getAvatarContentUrl(id, user);
    response.setHeader('Cache-Control', 'private, no-store');
    response.redirect(url);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza dados do usuário autenticado' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  updateMe(
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateMeDto,
  ): Promise<UserResponseDto> {
    return this.usersService.updateMe(user.id, dto);
  }

  @Patch('me/avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: Number(process.env.AVATAR_MAX_FILE_SIZE) || 2 * 1024 * 1024,
      },
      fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
          cb(new Error('Apenas imagens são permitidas'), false);
        } else {
          cb(null, true);
        }
      },
    }),
  )
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Atualiza avatar do usuário autenticado' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  uploadAvatar(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: { id: string },
  ): Promise<UserResponseDto> {
    return this.usersService.updateAvatar(user.id, file);
  }

  @Get('prospects')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lista solicitações de entrada pendentes (apenas ADMIN)',
  })
  @ApiResponse({ status: 200, type: [UserProspectResponseDto] })
  findProspects(): Promise<UserProspectResponseDto[]> {
    return this.usersService.findProspects();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Busca um usuário pelo ID' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  findOne(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<UserResponseDto> {
    return this.usersService.findOne(id, user);
  }

  @Patch(':id/access')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Aprova ou revoga o acesso de um usuário a um condomínio',
  })
  @ApiResponse({ status: 200, type: UserResponseDto })
  updateAccess(
    @Param('id') id: string,
    @Body() dto: UpdateUserAccessDto,
    @CurrentUser()
    user: {
      id: string;
      role: EffectiveRole;
      condominiumId: string | null;
    },
  ): Promise<UserResponseDto> {
    return this.usersService.updateAccess(id, dto, user);
  }

  @Post(':id/memberships')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Vincula um usuário a um condomínio, já aprovado',
    description:
      'Admin de plataforma. Cria o vínculo `APPROVED` com o cargo local informado; promote um pedido pendente se o par já existir.',
  })
  @ApiResponse({ status: 201, type: UserResponseDto })
  @ApiResponse({
    status: 404,
    description: 'Usuário ou condomínio inexistente',
  })
  addMembership(
    @Param('id') id: string,
    @Body() dto: CreateUserMembershipDto,
    @CurrentUser() user: { id: string; role: EffectiveRole },
  ): Promise<UserResponseDto> {
    return this.usersService.addMembership(id, dto, user);
  }

  @Delete(':id/memberships/:condominiumId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove o vínculo de um usuário com um condomínio',
    description:
      'Se o condomínio removido era o ativo, o escopo migra para outro vínculo aprovado.',
  })
  @ApiResponse({ status: 404, description: 'Vínculo inexistente' })
  removeMembership(
    @Param('id') id: string,
    @Param('condominiumId') condominiumId: string,
  ): Promise<void> {
    return this.usersService
      .removeMembership(id, condominiumId)
      .then(() => undefined);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza um usuário' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
  ): Promise<UserResponseDto> {
    return this.usersService.update(id, updateUserDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(GlobalRole.PLATFORM_ADMIN)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove um usuário' })
  @ApiResponse({ status: 204 })
  remove(@Param('id') id: string): Promise<void> {
    return this.usersService.remove(id);
  }
}
