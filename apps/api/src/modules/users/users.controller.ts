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
} from '@nestjs/common';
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
import { UserResponseDto } from './dto/user-response.dto';
import { UserProspectResponseDto } from './dto/user-prospect-response.dto';
import { FilterUsersDto } from './dto/filter-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '@condo-app/shared-types';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria um novo usuário' })
  @ApiResponse({ status: 201, type: UserResponseDto })
  create(@Body() createUserDto: CreateUserDto): Promise<UserResponseDto> {
    return this.usersService.create(createUserDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista usuários com filtros' })
  @ApiResponse({ status: 200, type: [UserResponseDto] })
  findAll(
    @Query() filterDto: FilterUsersDto,
    @CurrentUser()
    user: { id: string; role: UserRole; condominiumId: string | null },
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
  @Roles(UserRole.ADMIN)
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
  @Roles(UserRole.ADMIN, UserRole.SYNDIC)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Busca um usuário pelo ID' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  findOne(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: UserRole; condominiumId: string | null },
  ): Promise<UserResponseDto> {
    return this.usersService.findOne(id, user);
  }

  @Patch(':id/access')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SYNDIC)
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
      role: UserRole;
      condominiumId: string | null;
    },
  ): Promise<UserResponseDto> {
    return this.usersService.updateAccess(id, dto, user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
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
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove um usuário' })
  @ApiResponse({ status: 204 })
  remove(@Param('id') id: string): Promise<void> {
    return this.usersService.remove(id);
  }
}
