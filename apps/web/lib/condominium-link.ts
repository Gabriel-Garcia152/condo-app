import {
  CondominiumRole,
  type EffectiveRole,
  type IUserMembershipSummary,
  type MembershipStatus,
} from "@condo-app/shared-types";

/**
 * Regras de "já tenho vínculo com este condomínio?".
 *
 * Fica separado do componente porque a decisão não é de renderização: é a
 * mesma que o backend aplica ao recusar o `join()`, e o ambiente de teste do
 * web não renderiza React (ver `jest.config.ts`, `testEnvironment: "node"`).
 */
export interface CondominiumLinkState {
  /** `true` quando o vínculo já está aprovado, o que torna o pedido inútil. */
  isApproved: boolean;
  /** `true` quando existe vínculo, aprovado ou não. */
  hasLink: boolean;
  status?: MembershipStatus;
}

/**
 * Indexa os vínculos aprovados por condomínio.
 *
 * Só aprovados: é o que `user.memberships` traz (o switcher nunca deve
 * oferecer um condomínio onde a pessoa ainda não entrou). Vínculo `PENDING`
 * não é detectável a partir do usuário, o que é intencional — pedir de novo
 * reenvia a solicitação, e o `join()` do backend faz `upsert` para `PENDING`.
 */
export function indexApprovedMemberships(
  memberships: readonly IUserMembershipSummary[] | undefined
): Map<string, MembershipStatus> {
  const index = new Map<string, MembershipStatus>();
  for (const membership of memberships ?? []) {
    if (membership.status === "APPROVED") {
      index.set(membership.condominiumId, membership.status);
    }
  }
  return index;
}

export function getCondominiumLinkState(
  condominiumId: string | null,
  approved: ReadonlyMap<string, MembershipStatus>
): CondominiumLinkState {
  if (!condominiumId) {
    return { isApproved: false, hasLink: false };
  }

  const status = approved.get(condominiumId);
  return {
    isApproved: status !== undefined,
    hasLink: status !== undefined,
    status,
  };
}

/** Motivo exibido quando o pedido não faz sentido, ou `null` se faz. */
export function getJoinBlockedReason(
  state: CondominiumLinkState
): string | null {
  if (!state.isApproved) return null;
  return "Você já faz parte deste condomínio.";
}

/**
 * O menu de condomínio deve aparecer?
 *
 * `RESIDENT` e `SYNDIC` sim — o síndico profissional atende vários condomínios
 * (seção 4.2 do plano). `PLATFORM_ADMIN`/`WORKER` não: não pertencem a
 * condomínio nenhum (seção 4.1), então a lista seria vazia.
 *
 * Vale com **um** vínculo, e não a partir de dois como o switcher antigo: com
 * um só, o item "Adicionar condomínio" é a única porta de entrada do pedido, e
 * esconder o menu tiraria o morador do caminho.
 */
export function canSwitchCondominium(
  role: EffectiveRole | undefined,
  approvedCount: number
): boolean {
  if (role !== CondominiumRole.RESIDENT && role !== CondominiumRole.SYNDIC) {
    return false;
  }
  return approvedCount > 0;
}

/** Nome do condomínio ativo, ou `null` se o vínculo não vier no contexto. */
export function getActiveCondominiumName(
  memberships: readonly IUserMembershipSummary[] | undefined,
  activeCondominiumId: string | null
): string | null {
  if (!activeCondominiumId) return null;
  return (
    memberships?.find(
      (membership) => membership.condominiumId === activeCondominiumId
    )?.condominiumName ?? null
  );
}
