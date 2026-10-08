import { ForbiddenException } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
  MembershipStatus,
  RequestStatus,
  ServiceArea,
} from '@condo-app/shared-types';

export interface AccessUser {
  id: string;
  /** Role efetiva. Ver `resolve-user-context.ts` para a precedência. */
  role: EffectiveRole;
  /** Presente só para quem tem role global. */
  platformRole?: GlobalRole | null;
  condominiumId: string | null;
  /** Prestador: empresa do vínculo ativo (alimenta o bloqueio por empresa). */
  companyId?: string | null;
  /** Prestador: área do vínculo ativo (exigida para cotar). */
  trade?: ServiceArea | null;
  membershipStatus?: MembershipStatus;
}

export interface AccessRequest {
  requesterId: string;
  condominiumId: string;
  status: RequestStatus;
  area: ServiceArea;
  assignedWorkerId?: string | null;
}

/**
 * Acesso de worker depende de `CondominiumRestriction` (própria ou da
 * empresa). Os services que validam acesso entregam este pedaço do client.
 */
export type AccessDb = Pick<PrismaClient, 'condominiumRestriction'>;

/** Roles de condomínio: é delas que a membership é exigida. */
export const CONDOMINIUM_ROLES: readonly CondominiumRole[] = [
  CondominiumRole.RESIDENT,
  CondominiumRole.SYNDIC,
];

/** Fila de cotação: qualquer worker da área vê. */
export const WORKER_QUOTING_STATUSES: readonly RequestStatus[] = [
  RequestStatus.PENDING,
  RequestStatus.BUDGETING,
];

/** Execução + histórico/nota: só o prestador atribuído vê (Q3). */
export const WORKER_ASSIGNED_STATUSES: readonly RequestStatus[] = [
  RequestStatus.APPROVED,
  RequestStatus.IN_PROGRESS,
  RequestStatus.VALIDATING,
  RequestStatus.ADJUSTING,
  RequestStatus.COMPLETED,
  RequestStatus.CANCELED,
];

export function canWorkerAccessRequest(status: RequestStatus): boolean {
  return (
    WORKER_QUOTING_STATUSES.includes(status) ||
    WORKER_ASSIGNED_STATUSES.includes(status)
  );
}

export function hasCondominiumScope(user: AccessUser): boolean {
  return CONDOMINIUM_ROLES.includes(user.role as CondominiumRole);
}

/**
 * Quem tem role global não é escopado por condomínio, então não passa por
 * aprovação de vínculo. Para os demais, a membership ativa precisa estar
 * aprovada.
 */
export function isMemberApproved(user: AccessUser): boolean {
  if (!hasCondominiumScope(user)) {
    return true;
  }
  return user.membershipStatus === MembershipStatus.APPROVED;
}

export function assertApprovedMembership(user: AccessUser): void {
  if (!isMemberApproved(user)) {
    throw new ForbiddenException(
      'Aguarde a aprovação do seu cadastro no condomínio',
    );
  }
}

export async function isWorkerBlocked(
  db: AccessDb,
  worker: { id: string; companyId?: string | null },
  condominiumId: string,
): Promise<boolean> {
  const restrictions = await db.condominiumRestriction.findMany({
    where: { condominiumId },
    select: { companyId: true, workerId: true },
  });

  return restrictions.some((r) => {
    if (r.workerId === worker.id) return true;
    if (r.companyId && worker.companyId && r.companyId === worker.companyId)
      return true;
    return false;
  });
}

/**
 * Valida se `user` pode acessar `request`. Assíncrono porque o worker depende
 * de `CondominiumRestriction` (bloqueio de prestador/empresa) no condomínio.
 *
 * Regras do worker (ver `docs/plans/WORKER_FLOW.md` — política de acesso):
 * 1. sem restrição (própria ou da empresa) no condomínio, e
 * 2. `area == trade` com `status ∈ {PENDING, BUDGETING}` (fila de cotação), ou
 * 3. `assignedWorkerId == user.id` com `status` de execução/histórico (Q3).
 */
export async function assertCanAccessRequest(
  db: AccessDb,
  user: AccessUser,
  request: AccessRequest,
): Promise<void> {
  if (user.role === GlobalRole.PLATFORM_ADMIN) return;

  if (user.role === GlobalRole.WORKER) {
    const blocked = await isWorkerBlocked(
      db,
      { id: user.id, companyId: user.companyId },
      request.condominiumId,
    );
    if (blocked) {
      throw new ForbiddenException(
        'Seu prestador ou sua empresa está bloqueado neste condomínio',
      );
    }

    const quoting =
      WORKER_QUOTING_STATUSES.includes(request.status) &&
      request.area === user.trade;
    const assigned =
      request.assignedWorkerId === user.id &&
      WORKER_ASSIGNED_STATUSES.includes(request.status);

    if (!quoting && !assigned) {
      throw new ForbiddenException(
        'Esta solicitação não está disponível para o seu perfil',
      );
    }
    return;
  }

  assertApprovedMembership(user);

  if (request.condominiumId !== user.condominiumId) {
    throw new ForbiddenException(
      'Você só pode acessar solicitações do seu condomínio',
    );
  }
}
