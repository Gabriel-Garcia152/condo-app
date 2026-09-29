import { ForbiddenException } from '@nestjs/common';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
  MembershipStatus,
  RequestStatus,
} from '@condo-app/shared-types';

export interface AccessUser {
  id: string;
  /** Role efetiva. Ver `resolve-user-context.ts` para a precedência. */
  role: EffectiveRole;
  /** Presente só para quem tem role global. */
  platformRole?: GlobalRole | null;
  condominiumId: string | null;
  companyId?: string | null;
  membershipStatus?: MembershipStatus;
}

export interface AccessRequest {
  requesterId: string;
  condominiumId: string;
  status: RequestStatus;
}

/** Roles de condomínio: é delas que a membership é exigida. */
export const CONDOMINIUM_ROLES: readonly CondominiumRole[] = [
  CondominiumRole.RESIDENT,
  CondominiumRole.SYNDIC,
];

export const WORKER_INVISIBLE_STATUSES: readonly RequestStatus[] = [
  RequestStatus.OPEN,
];

export function canWorkerAccessRequest(status: RequestStatus): boolean {
  return !WORKER_INVISIBLE_STATUSES.includes(status);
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

export function assertCanAccessRequest(
  user: AccessUser,
  request: AccessRequest,
): void {
  if (user.role === GlobalRole.PLATFORM_ADMIN) return;

  if (user.role === GlobalRole.WORKER) {
    if (!canWorkerAccessRequest(request.status)) {
      throw new ForbiddenException(
        'Você só pode acessar solicitações após a aprovação do síndico',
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
