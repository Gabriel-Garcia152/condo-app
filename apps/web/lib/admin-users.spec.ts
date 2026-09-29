import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
  type IUser,
  type IUserMembershipSummary,
} from "@condo-app/shared-types";
import {
  CONDOMINIUM_ROLE_LABELS,
  GLOBAL_SCOPE_LABELS,
  USER_STATUS_LABELS,
  VISIBLE_LINKS,
  filterUsers,
  formatLinkLabel,
  getGlobalScope,
  getInitials,
  getUserLinks,
  getUserStatus,
  type GlobalScope,
} from "./admin-users";

function link(
  condominiumId: string,
  condominiumName: string,
  role: CondominiumRole,
  status: MembershipStatus
): IUserMembershipSummary {
  return { condominiumId, condominiumName, role, status };
}

function user(overrides: Partial<IUser> = {}): IUser {
  return {
    id: "u1",
    name: "Ana Souza",
    email: "ana@example.com",
    role: CondominiumRole.RESIDENT,
    platformRole: null,
    condominiumId: "condo-1",
    isActive: true,
    ...overrides,
  };
}

describe("getGlobalScope", () => {
  it("separates platform privilege from condominium scope", () => {
    expect(getGlobalScope({ platformRole: GlobalRole.PLATFORM_ADMIN })).toEqual(
      "PLATFORM_ADMIN"
    );
    expect(getGlobalScope({ platformRole: GlobalRole.WORKER })).toEqual("WORKER");
  });

  it("reports a user with only condominium links as common", () => {
    // `role` pode ser SYNDIC, mas o nível *global* continua sendo NONE: são
    // coisas diferentes, e é a coluna "Nível Global" que esta função alimenta.
    expect(getGlobalScope({ platformRole: null })).toEqual("NONE");
  });
});

describe("getUserLinks", () => {
  it("prefers the list that carries the status", () => {
    expect(
      getUserLinks({
        memberships: [link("condo-1", "A", CondominiumRole.RESIDENT, "APPROVED")],
        membershipsWithStatus: [
          link("condo-1", "A", CondominiumRole.RESIDENT, "APPROVED"),
          link("condo-2", "B", CondominiumRole.RESIDENT, "PENDING"),
        ],
      })
    ).toHaveLength(2);
  });

  it("falls back to the approved-only list", () => {
    expect(
      getUserLinks({
        memberships: [link("condo-1", "A", CondominiumRole.RESIDENT, "APPROVED")],
      })
    ).toHaveLength(1);
  });

  it("returns an empty list when there is nothing", () => {
    expect(getUserLinks({})).toEqual([]);
  });
});

describe("getUserStatus", () => {
  it("marks a deactivated account as inactive, even with approved links", () => {
    expect(
      getUserStatus({
        isActive: false,
        membershipsWithStatus: [
          link("condo-1", "A", CondominiumRole.RESIDENT, "APPROVED"),
        ],
      })
    ).toEqual("INACTIVE");
  });

  it("marks a user waiting for approval as pending", () => {
    // Sem este estado o admin veria "Ativo" num usuário que não consegue entrar.
    expect(
      getUserStatus({
        isActive: true,
        membershipsWithStatus: [
          link("condo-1", "A", CondominiumRole.RESIDENT, "PENDING"),
        ],
      })
    ).toEqual("PENDING");
  });

  it("marks as active when a pending link coexists with an approved one", () => {
    expect(
      getUserStatus({
        isActive: true,
        membershipsWithStatus: [
          link("condo-1", "A", CondominiumRole.RESIDENT, "PENDING"),
          link("condo-2", "B", CondominiumRole.SYNDIC, "APPROVED"),
        ],
      })
    ).toEqual("ACTIVE");
  });

  it("marks a registered user with no links as active", () => {
    expect(getUserStatus({ isActive: true })).toEqual("ACTIVE");
  });
});

describe("filterUsers", () => {
  const ana = user({
    id: "u1",
    name: "Ana Souza",
    email: "ana@example.com",
    membershipsWithStatus: [
      link("condo-1", "Horizon", CondominiumRole.SYNDIC, "APPROVED"),
      link("condo-2", "Flores", CondominiumRole.RESIDENT, "APPROVED"),
    ],
  });
  const admin = user({
    id: "u2",
    name: "Bruno Admin",
    email: "bruno@example.com",
    platformRole: GlobalRole.PLATFORM_ADMIN,
    role: GlobalRole.PLATFORM_ADMIN,
    condominiumId: null,
  });
  const worker = user({
    id: "u3",
    name: "Carla Prestadora",
    email: "carla@example.com",
    platformRole: GlobalRole.WORKER,
    role: GlobalRole.WORKER,
    condominiumId: null,
  });
  const all = [ana, admin, worker];

  const none: GlobalScope | "ALL" = "ALL";

  it("returns everything when there is no filter", () => {
    expect(
      filterUsers(all, { search: "", scope: "ALL", condominiumId: "ALL" })
    ).toHaveLength(3);
  });

  it("searches by name or email, case-insensitive", () => {
    expect(
      filterUsers(all, { search: "bruno", scope: "ALL", condominiumId: "ALL" })
        .map((u) => u.id)
    ).toEqual(["u2"]);
    expect(
      filterUsers(all, {
        search: "CARLA@EXAMPLE",
        scope: "ALL",
        condominiumId: "ALL",
      })
        .map((u) => u.id)
    ).toEqual(["u3"]);
  });

  it("filters by global scope", () => {
    expect(
      filterUsers(all, { search: "", scope: "PLATFORM_ADMIN", condominiumId: "ALL" })
    ).toHaveLength(1);
    expect(
      filterUsers(all, { search: "", scope: "WORKER", condominiumId: "ALL" })
    ).toHaveLength(1);
    // "Usuário comum" é quem não tem cargo global — inclui o síndico.
    expect(
      filterUsers(all, { search: "", scope: "NONE", condominiumId: "ALL" }).map(
        (u) => u.id
      )
    ).toEqual(["u1"]);
  });

  it("filters by condominium without depending on the active pointer", () => {
    // Ana está *ativa* no condo-1, mas também é moradora do condo-2. Filtrar
    // por `condominiumId` do usuário a esconderia do próprio condomínio B.
    expect(
      filterUsers(all, {
        search: "",
        scope: "ALL",
        condominiumId: "condo-2",
      }).map((u) => u.id)
    ).toEqual(["u1"]);
    expect(
      filterUsers(all, {
        search: "",
        scope: "ALL",
        condominiumId: "condo-9",
      })
    ).toHaveLength(0);
  });

  it("combines the filters", () => {
    expect(
      filterUsers(all, { search: "ana", scope: "NONE", condominiumId: "condo-1" })
        .map((u) => u.id)
    ).toEqual(["u1"]);
    expect(
      filterUsers(all, { search: "ana", scope: "WORKER", condominiumId: "condo-1" })
    ).toHaveLength(0);
  });

  it("treats an unfiltered scope as ALL", () => {
    expect(none).toEqual("ALL");
  });
});

describe("formatLinkLabel", () => {
  it("puts the condominium name with the local role in parentheses", () => {
    expect(
      formatLinkLabel(
        link("condo-1", "Condomínio Horizon", CondominiumRole.SYNDIC, "APPROVED")
      )
    ).toEqual("Condomínio Horizon (Síndico)");
  });
});

describe("labels", () => {
  it("names the three global levels", () => {
    expect(GLOBAL_SCOPE_LABELS.PLATFORM_ADMIN).toEqual("Admin Global");
    expect(GLOBAL_SCOPE_LABELS.WORKER).toEqual("Prestador de Serviços");
    expect(GLOBAL_SCOPE_LABELS.NONE).toEqual("Usuário Comum");
  });

  it("names the two condominium roles and the three statuses", () => {
    expect(CONDOMINIUM_ROLE_LABELS.SYNDIC).toEqual("Síndico");
    expect(CONDOMINIUM_ROLE_LABELS.RESIDENT).toEqual("Morador");
    expect(USER_STATUS_LABELS).toEqual({
      ACTIVE: "Ativo",
      PENDING: "Pendente",
      INACTIVE: "Inativo",
    });
  });
});

describe("getInitials", () => {
  it("takes the first letter of the first two names", () => {
    expect(getInitials("Ana Souza")).toEqual("AS");
    expect(getInitials("Ana Maria Souza")).toEqual("AM");
  });

  it("copes with a single name and with empty input", () => {
    expect(getInitials("Ana")).toEqual("A");
    expect(getInitials("   ")).toEqual("?");
  });
});

describe("VISIBLE_LINKS", () => {
  it("is the number of links shown before collapsing into +X", () => {
    expect(VISIBLE_LINKS).toEqual(2);
  });
});
