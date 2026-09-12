import { ForbiddenException } from '@nestjs/common';
import {
  MembershipStatus,
  RequestStatus,
  UserRole,
} from '@condo-app/shared-types';

export interface AccessUser {
  id: string;
  role: UserRole;
  condominiumId: string | null;
  companyId?: string | null;
  membershipStatus?: MembershipStatus;
}

export interface AccessRequest {
  requesterId: string;
  condominiumId: string;
  status: RequestStatus;
}

export const WORKER_INVISIBLE_STATUSES: readonly RequestStatus[] = [
  RequestStatus.OPEN,
];

export function canWorkerAccessRequest(status: RequestStatus): boolean {
  return !WORKER_INVISIBLE_STATUSES.includes(status);
}

export function isMemberApproved(user: AccessUser): boolean {
  if (user.role !== UserRole.RESIDENT && user.role !== UserRole.SYNDIC) {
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
  if (user.role === UserRole.ADMIN) return;

  if (user.role === UserRole.WORKER) {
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
