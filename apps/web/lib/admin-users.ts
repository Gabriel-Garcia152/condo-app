import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
  type IUser,
  type IUserMembershipSummary,
} from "@condo-app/shared-types";

/**
 * Regras da tela de administração de usuários.
 *
 * Ficam fora do componente porque são decisão de negócio, não de renderização,
 * e o ambiente de teste do web é `node` (`jest.config.ts`), sem React — o mesmo
 * motivo de `condominium-link.ts`.
 */

export type GlobalScope = "PLATFORM_ADMIN" | "WORKER" | "NONE";

export type UserStatus = "ACTIVE" | "PENDING" | "INACTIVE";

export interface UserFilters {
  search: string;
  scope: GlobalScope | "ALL";
  condominiumId: string | "ALL";
}

export const GLOBAL_SCOPE_LABELS: Record<GlobalScope, string> = {
  PLATFORM_ADMIN: "Admin Global",
  WORKER: "Prestador de Serviços",
  NONE: "Usuário Comum",
};

export const CONDOMINIUM_ROLE_LABELS: Record<CondominiumRole, string> = {
  [CondominiumRole.SYNDIC]: "Síndico",
  [CondominiumRole.RESIDENT]: "Morador",
};

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: "Ativo",
  PENDING: "Pendente",
  INACTIVE: "Inativo",
};

/**
 * Nível global de privilégio.
 *
 * `NONE` não é "sem cargo" no sentido de usuário quebrado: é quem só tem
 * vínculos de condomínio, que é a maioria. Distinguir `NONE` de `WORKER` aqui é
 * o que permite a coluna "Nível Global" mostrar três badges em vez de tentar
 * espremer escopo por prédio e global no mesmo lugar.
 */
export function getGlobalScope(user: Pick<IUser, "platformRole">): GlobalScope {
  if (user.platformRole === GlobalRole.PLATFORM_ADMIN) return "PLATFORM_ADMIN";
  if (user.platformRole === GlobalRole.WORKER) return "WORKER";
  return "NONE";
}

/**
 * Todos os vínculos conhecidos do usuário, com status.
 *
 * Usa `membershipsWithStatus` (só a rota de administração devolve) e cai para
 * `memberships` para não quebrar se a lista vier de outro lugar.
 */
export function getUserLinks(
  user: Pick<IUser, "memberships" | "membershipsWithStatus">
): IUserMembershipSummary[] {
  return user.membershipsWithStatus ?? user.memberships ?? [];
}

/**
 * Status do cadastro, na ordem em que a coluna de badge precisa decidir.
 *
 * `INACTIVE` ganha de tudo: uma conta desativada não é "ativa" só porque ainda
 * tem vínculo. `PENDING` é quem tem pedido esperando e nenhum vínculo aprovado —
 * é o mesmo bloqueio da tela inicial, e sem ele o admin veria "Ativo" num
 * usuário que não consegue nem entrar.
 */
export function getUserStatus(
  user: Pick<IUser, "isActive" | "memberships" | "membershipsWithStatus">
): UserStatus {
  if (user.isActive === false) return "INACTIVE";

  const links = getUserLinks(user);
  const hasApproved = links.some((l) => l.status === MembershipStatus.APPROVED);
  if (!hasApproved && links.some((l) => l.status === MembershipStatus.PENDING)) {
    return "PENDING";
  }
  return "ACTIVE";
}

export function filterUsers(
  users: IUser[],
  filters: UserFilters
): IUser[] {
  const term = filters.search.trim().toLowerCase();

  return users.filter((user) => {
    if (term) {
      const haystack = `${user.name} ${user.email}`.toLowerCase();
      if (!haystack.includes(term)) return false;
    }

    if (filters.scope !== "ALL" && getGlobalScope(user) !== filters.scope) {
      return false;
    }

    if (filters.condominiumId !== "ALL") {
      // Filtra por vínculo, nunca por `user.condominiumId`: o ponteiro é o
      // condomínio *ativo* de cada pessoa, então usá-lo esconderia de quem
      // administra exatamente os usuários multi-condomínio.
      const linked = getUserLinks(user).some(
        (l) => l.condominiumId === filters.condominiumId
      );
      if (!linked) return false;
    }

    return true;
  });
}

/** Quantos vínculos cabem na célula antes de virar "+X mais". */
export const VISIBLE_LINKS = 2;

/** Rótulo curto do vínculo, usado nos badges: `Nome (Síndico)`. */
export function formatLinkLabel(link: IUserMembershipSummary): string {
  return `${link.condominiumName} (${CONDOMINIUM_ROLE_LABELS[link.role]})`;
}

/** Iniciais para o avatar, no mesmo formato do resto do app. */
export function getInitials(name: string): string {
  const parts = name.trim().split(" ").filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
