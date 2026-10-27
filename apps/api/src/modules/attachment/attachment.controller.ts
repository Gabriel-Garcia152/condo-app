import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  HttpCode,
  HttpStatus,
  BadRequestException,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AttachmentService } from './attachment.service';
import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { AttachmentResponseDto } from './dto/attachment-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
} from '@condo-app/shared-types';

@ApiTags('attachments')
@Controller('attachments')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AttachmentController {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(
    CondominiumRole.RESIDENT,
    CondominiumRole.SYNDIC,
    GlobalRole.PLATFORM_ADMIN,
    GlobalRole.WORKER,
  )
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: Number(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024,
      },
      fileFilter: (_req, file, cb) => {
        // `FileInterceptor` não intercepta erro de filtro: `cb(new Error())`
        // vira 500. Exception do Nest vira 400 no filtro global.
        if (!file.mimetype.startsWith('image/')) {
          cb(new BadRequestException('Apenas imagens são permitidas'), false);
        } else {
          cb(null, true);
        }
      },
    }),
  )
  @ApiOperation({ summary: 'Upload de anexo para uma solicitação' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, type: AttachmentResponseDto })
  create(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateAttachmentDto,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<AttachmentResponseDto> {
    return this.attachmentService.create(dto, file, user);
  }

  @Get('by-request/:requestId')
  @ApiOperation({ summary: 'Lista anexos de uma solicitação' })
  @ApiResponse({ status: 200, type: [AttachmentResponseDto] })
  findByRequest(
    @Param('requestId') requestId: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<AttachmentResponseDto[]> {
    return this.attachmentService.findByRequest(requestId, user);
  }

  @Get(':id/content')
  @Throttle({
    short: { limit: 30, ttl: 1000 },
    long: { limit: 120, ttl: 60000 },
  })
  @ApiOperation({
    summary: 'Acessa um anexo com autorização e link temporário',
  })
  @ApiResponse({
    status: 302,
    description: 'Redireciona para o arquivo assinado',
  })
  async getContent(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
    @Res() response: Response,
  ): Promise<void> {
    const url = await this.attachmentService.getContentUrl(id, user);
    response.setHeader('Cache-Control', 'private, no-store');
    response.redirect(url);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(
    CondominiumRole.RESIDENT,
    CondominiumRole.SYNDIC,
    GlobalRole.PLATFORM_ADMIN,
  )
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove um anexo' })
  @ApiResponse({ status: 204 })
  remove(
    @Param('id') id: string,
    @CurrentUser()
    user: { id: string; role: EffectiveRole; condominiumId: string | null },
  ): Promise<void> {
    return this.attachmentService.remove(id, user);
  }
}
