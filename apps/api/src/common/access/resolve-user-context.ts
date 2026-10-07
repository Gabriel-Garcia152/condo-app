import type {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
} from '@condo-app/shared-types';

/**
 * Vínculo mínimo que o resolvedor precisa. Aceita o formato bruto do Prisma
 * (`memberships` com `condominium` incluído) ou já normalizado.
 */
export interface ContextMembership {
  condominiumId: string;
  status: MembershipStatus;
  role: CondominiumRole;
  condominium?: { name: string } | null;
}

export interface ResolveUserContextInput {
  platformRole?: GlobalRole | null;
  condominiumId?: string | null;
  memberships?: readonly ContextMembership[];
}

export interface ResolvedUserContext {
  /**
   * `platformRole` vence a membership (ver
   * `docs/plans/MULTI_CONDOMINIUM_PLAN.md` §2): quem tem role global é
   * global e não pode ser rebaixado a um condomínio.
   *
   * O fallback final em `RESIDENT` mantém o comportamento anterior para o
   * usuário sem condomínio ativo, que fica bloqueado por
   * `membershipStatus` indefinido.
   */
  role: GlobalRole | CondominiumRole;
  /** `null` quando não há condomínio ativo, ou quando o ponteiro está pendurado. */
  condominiumId: string | null;
  membershipStatus?: MembershipStatus;
  /** Role da membership ativa. Ausente para quem tem `platformRole`. */
  condominiumRole?: CondominiumRole;
  /** Vínculos aprovados, na ordem de criação, para o switcher. */
  approvedMemberships: ReadonlyArray<{
    condominiumId: string;
    condominiumName: string;
    role: CondominiumRole;
    status: MembershipStatus;
  }>;
}

/**
 * Resolve o contexto efetivo do usuário a partir de um usuário do banco.
 *
 * Puramente funcional de propósito: `JwtStrategy.validate` e
 * `AuthService.buildAuthUser` construíam o mesmo objeto por conta própria, e
 * essa duplicação é o que fez os dois divergirem quando o plano de
 * multi-condomínio mudou a semântica de `role`.
 */
export function resolveUserContext(
  input: ResolveUserContextInput,
): ResolvedUserContext {
  const memberships = input.memberships ?? [];

  const approvedMemberships = memberships
    .filter((m) => m.status === 'APPROVED')
    .map((m) => ({
      condominiumId: m.condominiumId,
      condominiumName: m.condominium?.name ?? '',
      role: m.role,
      status: m.status,
    }));

  // Ponteiro pendurado: `User.condominiumId` aponta para `Condominium`, não
  // para a membership, então a linha do vínculo pode ter sido apagada. Nesse
  // caso tratamos como "sem condomínio ativo" em vez de devolver role vazio.
  const activeMembership = input.condominiumId
    ? memberships.find((m) => m.condominiumId === input.condominiumId)
    : undefined;

  const condominiumId = activeMembership ? (input.condominiumId ?? null) : null;

  if (input.platformRole) {
    return {
      role: input.platformRole,
      condominiumId,
      membershipStatus: activeMembership?.status,
      approvedMemberships,
    };
  }

  return {
    role: activeMembership?.role ?? 'RESIDENT',
    condominiumId,
    membershipStatus: activeMembership?.status,
    condominiumRole: activeMembership?.role,
    approvedMemberships,
  };
}
