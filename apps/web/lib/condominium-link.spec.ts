import {
  indexApprovedMemberships,
  getCondominiumLinkState,
  getJoinBlockedReason,
  canSwitchCondominium,
  getActiveCondominiumName,
} from "./condominium-link";
import type { IUserMembershipSummary } from "@condo-app/shared-types";

const memberships: IUserMembershipSummary[] = [
  {
    condominiumId: "condo-1",
    condominiumName: "Condomínio A",
    role: "SYNDIC",
    status: "APPROVED",
  },
  {
    condominiumId: "condo-2",
    condominiumName: "Condomínio B",
    role: "RESIDENT",
    status: "APPROVED",
  },
];

describe("indexApprovedMemberships", () => {
  it("indexa os vínculos aprovados por condomínio", () => {
    const index = indexApprovedMemberships(memberships);

    expect(index.size).toBe(2);
    expect(index.get("condo-1")).toBe("APPROVED");
    expect(index.get("condo-2")).toBe("APPROVED");
  });

  it("ignora vínculos que não estão aprovados", () => {
    const index = indexApprovedMemberships([
      ...memberships,
      {
        condominiumId: "condo-3",
        condominiumName: "Condomínio C",
        role: "RESIDENT",
        status: "PENDING",
      },
    ]);

    expect(index.has("condo-3")).toBe(false);
  });

  it("aceita usuário sem vínculos", () => {
    expect(indexApprovedMemberships(undefined).size).toBe(0);
    expect(indexApprovedMemberships([]).size).toBe(0);
  });
});

describe("getCondominiumLinkState", () => {
  const approved = indexApprovedMemberships(memberships);

  it("reconhece condomínio já aprovado", () => {
    const state = getCondominiumLinkState("condo-1", approved);

    expect(state).toEqual({
      isApproved: true,
      hasLink: true,
      status: "APPROVED",
    });
  });

  it("trata condomínio sem vínculo como disponível para pedido", () => {
    const state = getCondominiumLinkState("condo-9", approved);

    expect(state).toEqual({ isApproved: false, hasLink: false });
  });

  it("não acusa vínculo quando nada foi selecionado", () => {
    expect(getCondominiumLinkState(null, approved)).toEqual({
      isApproved: false,
      hasLink: false,
    });
  });
});

describe("getJoinBlockedReason", () => {
  const approved = indexApprovedMemberships(memberships);

  it("bloqueia o pedido para condomínio já aprovado", () => {
    const state = getCondominiumLinkState("condo-1", approved);

    expect(getJoinBlockedReason(state)).toBe(
      "Você já faz parte deste condomínio."
    );
  });

  it("libera o pedido para condomínio novo", () => {
    const state = getCondominiumLinkState("condo-9", approved);

    expect(getJoinBlockedReason(state)).toBeNull();
  });
});

describe("canSwitchCondominium", () => {
  it("shows the menu for a resident with a single approved link", () => {
    // Com um vínculo só, "Adicionar condomínio" é a única porta de entrada do
    // pedido — o switcher antigo exigia dois e deixava o morador sem caminho.
    expect(canSwitchCondominium("RESIDENT", 1)).toBe(true);
  });

  it("shows the menu for a syndic", () => {
    // O síndico profissional atende vários condomínios (seção 4.2 do plano).
    expect(canSwitchCondominium("SYNDIC", 1)).toBe(true);
    expect(canSwitchCondominium("SYNDIC", 3)).toBe(true);
  });

  it("hides the menu for platform roles, which belong to no condominium", () => {
    expect(canSwitchCondominium("PLATFORM_ADMIN", 0)).toBe(false);
    expect(canSwitchCondominium("WORKER", 0)).toBe(false);
    // Mesmo com vínculo herdado, o escopo global manda.
    expect(canSwitchCondominium("PLATFORM_ADMIN", 2)).toBe(false);
  });

  it("hides the menu when there is no approved link", () => {
    expect(canSwitchCondominium("RESIDENT", 0)).toBe(false);
    expect(canSwitchCondominium(undefined, 0)).toBe(false);
  });
});

describe("getActiveCondominiumName", () => {
  it("resolves the active condominium from the memberships in context", () => {
    expect(getActiveCondominiumName(memberships, "condo-2")).toEqual(
      "Condomínio B"
    );
  });

  it("returns null when there is no active condominium", () => {
    // O ponteiro pode estar vazio mesmo com vínculos: o morador de primeiro
    // acesso cai na tela de espera, e o admin de plataforma nunca tem um.
    expect(getActiveCondominiumName(memberships, null)).toBeNull();
    expect(getActiveCondominiumName([], "condo-1")).toBeNull();
  });

  it("returns null when the memberships are missing", () => {
    expect(getActiveCondominiumName(undefined, "condo-1")).toBeNull();
  });
});
