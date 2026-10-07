import {
  Injectable,
  Logger,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  CondominiumRole,
  GlobalRole,
  RequestStatus,
} from '@condo-app/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRatingDto } from './dto/create-rating.dto';
import { RatingResponseDto } from './dto/rating-response.dto';
import {
  assertApprovedMembership,
  assertCanAccessRequest,
  type AccessUser,
} from '../../common/access/request-access.policy';

/**
 * Avaliação (WORKER_FLOW — decisão 6, Q2):
 * - autores: o morador que abriu a solicitação ou o síndico do condomínio;
 * - somente para solicitações `COMPLETED`;
 * - 1 avaliação por solicitação (`Rating.requestId` é `@unique`);
 * - a média/contagem são recalculadas na `CompanyMembership` do prestador.
 */
@Injectable()
export class RatingService {
  private readonly logger = new Logger(RatingService.name);

  constructor(private readonly prisma: PrismaService) {}

  async rate(
    requestId: string,
    dto: CreateRatingDto,
    user: AccessUser,
  ): Promise<RatingResponseDto> {
    assertApprovedMembership(user);

    const request = await this.prisma.request.findUnique({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException(`Solicitação ${requestId} não encontrada`);
    }
    await assertCanAccessRequest(this.prisma, user, request);

    if (request.status !== RequestStatus.COMPLETED) {
      throw new BadRequestException(
        'Só é possível avaliar após a conclusão do serviço',
      );
    }

    if (user.role !== CondominiumRole.SYNDIC && user.role !== CondominiumRole.RESIDENT) {
      throw new ForbiddenException(
        'Somente o morador solicitante ou o síndico podem avaliar',
      );
    }
    if (
      user.role === CondominiumRole.RESIDENT &&
      request.requesterId !== user.id
    ) {
      throw new ForbiddenException(
        'Somente o morador que abriu a solicitação pode avaliar',
      );
    }

    const workerId = request.assignedWorkerId;
    if (!workerId) {
      throw new BadRequestException(
        'Solicitação concluída sem prestador responsável — contate o suporte',
      );
    }

    const rating = await this.prisma.$transaction(async (tx) => {
      let created: {
        id: string;
        score: number;
        comment: string | null;
        createdAt: Date;
        requestId: string;
        workerId: string;
        authorId: string;
        authorRole: CondominiumRole;
        worker: { name: string };
      };

      try {
        created = (await tx.rating.create({
          data: {
            score: dto.score,
            comment: dto.comment ?? null,
            requestId,
            workerId,
            authorId: user.id,
            authorRole: user.role as CondominiumRole,
          },
          include: { worker: { select: { name: true } } },
        })) as typeof created;
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err && err.code === 'P2002') {
          throw new ConflictException(
            'Esta solicitação já foi avaliada — a primeira avaliação é registrada',
          );
        }
        throw err;
      }

      const agg = await tx.rating.aggregate({
        where: { workerId },
        _avg: { score: true },
        _count: { _all: true },
      });

      await tx.companyMembership.updateMany({
        where: { userId: workerId },
        data: {
          ratingAvg: agg._avg.score ?? 0,
          ratingCount: agg._count._all,
        },
      });

      return created;
    });

    this.logger.log(
      JSON.stringify({
        event: 'RATING_CREATED',
        requestId,
        workerId,
        score: rating.score,
        authorId: rating.authorId,
        timestamp: new Date().toISOString(),
      }),
    );

    return {
      id: rating.id,
      score: rating.score,
      comment: rating.comment,
      createdAt: rating.createdAt,
      requestId: rating.requestId,
      workerId: rating.workerId,
      workerName: rating.worker.name,
      authorId: rating.authorId,
      authorRole: rating.authorRole as CondominiumRole,
    };
  }

  async findByRequest(
    requestId: string,
    user: AccessUser,
  ): Promise<RatingResponseDto | null> {
    assertApprovedMembership(user);

    const request = await this.prisma.request.findUnique({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException(`Solicitação ${requestId} não encontrada`);
    }
    await assertCanAccessRequest(this.prisma, user, request);

    // Visibilidade: solicitante, síndico, prestador executante e admin.
    if (user.role === GlobalRole.WORKER && request.assignedWorkerId !== user.id) {
      throw new ForbiddenException(
        'Somente o prestador responsável enxerga a avaliação desta solicitação',
      );
    }

    const rating = await this.prisma.rating.findUnique({
      where: { requestId },
      include: { worker: { select: { name: true } } },
    });

    if (!rating) return null;

    return {
      id: rating.id,
      score: rating.score,
      comment: rating.comment,
      createdAt: rating.createdAt,
      requestId: rating.requestId,
      workerId: rating.workerId,
      workerName: rating.worker.name,
      authorId: rating.authorId,
      authorRole: rating.authorRole as CondominiumRole,
    };
  }
}