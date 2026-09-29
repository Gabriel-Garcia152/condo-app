import {
  getMe,
  updateMe,
  listMembers,
  updateUserAccess,
  listMyCondominiums,
  switchActiveCondominium,
} from "./users";
import { api } from "@/lib/axios";

jest.mock("@/lib/axios", () => ({
  api: { get: jest.fn(), patch: jest.fn() },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockUser = {
  id: "user-1",
  name: "Test User",
  email: "test@condo.app",
  role: "RESIDENT",
  condominiumId: "condo-1",
};

describe("getMe", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca o usuário autenticado", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: mockUser });

    const result = await getMe();

    expect(mockedApi.get).toHaveBeenCalledWith("/users/me");
    expect(result).toEqual(mockUser);
  });
});

describe("updateMe", () => {
  beforeEach(() => jest.clearAllMocks());

  it("atualiza o perfil do usuário", async () => {
    mockedApi.patch.mockResolvedValueOnce({
      data: { ...mockUser, name: "Novo Nome" },
    });

    const result = await updateMe({ name: "Novo Nome" });

    expect(mockedApi.patch).toHaveBeenCalledWith("/users/me", {
      name: "Novo Nome",
    });
    expect(result.name).toBe("Novo Nome");
  });
});

describe("listMembers", () => {
  beforeEach(() => jest.clearAllMocks());

  it("lista membros sem filtro de status", async () => {
    const mockMembers = [
      {
        id: "member-1",
        name: "Ana",
        email: "ana@condo.app",
        role: "RESIDENT",
        status: "PENDING",
        createdAt: "2026-08-01T00:00:00.000Z",
        approvedAt: null,
      },
    ];
    mockedApi.get.mockResolvedValueOnce({ data: mockMembers });

    const result = await listMembers("condo-1");

    expect(mockedApi.get).toHaveBeenCalledWith("/condominium/condo-1/members", {
      params: {},
    });
    expect(result).toEqual(mockMembers);
  });

  it("lista membros filtrando por status", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [] });

    const result = await listMembers("condo-1", "PENDING");

    expect(mockedApi.get).toHaveBeenCalledWith("/condominium/condo-1/members", {
      params: { status: "PENDING" },
    });
    expect(result).toEqual([]);
  });
});

describe("updateUserAccess", () => {
  beforeEach(() => jest.clearAllMocks());

  it("aprova um candidato", async () => {
    mockedApi.patch.mockResolvedValueOnce({
      data: { ...mockUser, id: "member-1" },
    });

    const result = await updateUserAccess("member-1", {
      status: "APPROVED",
      condominiumId: "condo-1",
    });

    expect(mockedApi.patch).toHaveBeenCalledWith("/users/member-1/access", {
      status: "APPROVED",
      condominiumId: "condo-1",
    });
    expect(result.id).toBe("member-1");
  });

  it("revoga o acesso de um morador", async () => {
    mockedApi.patch.mockResolvedValueOnce({
      data: { ...mockUser, id: "member-1" },
    });

    const result = await updateUserAccess("member-1", {
      status: "REJECTED",
      condominiumId: "condo-1",
    });

    expect(mockedApi.patch).toHaveBeenCalledWith("/users/member-1/access", {
      status: "REJECTED",
      condominiumId: "condo-1",
    });
    expect(result.id).toBe("member-1");
  });
});

describe("listMyCondominiums", () => {
  beforeEach(() => jest.clearAllMocks());

  it("lista os vínculos aprovados do usuário atual", async () => {
    const memberships = [
      {
        condominiumId: "condo-1",
        condominiumName: "Condomínio A",
        role: "SYNDIC",
        status: "APPROVED",
      },
    ];
    mockedApi.get.mockResolvedValueOnce({ data: memberships });

    const result = await listMyCondominiums();

    expect(mockedApi.get).toHaveBeenCalledWith("/users/me/condominiums");
    expect(result).toEqual(memberships);
  });
});

describe("switchActiveCondominium", () => {
  beforeEach(() => jest.clearAllMocks());

  it("troca o condomínio ativo", async () => {
    mockedApi.patch.mockResolvedValueOnce({
      data: { ...mockUser, condominiumId: "condo-2", role: "SYNDIC" },
    });

    const result = await switchActiveCondominium("condo-2");

    expect(mockedApi.patch).toHaveBeenCalledWith(
      "/users/me/active-condominium",
      { condominiumId: "condo-2" }
    );
    expect(result.condominiumId).toBe("condo-2");
    expect(result.role).toBe("SYNDIC");
  });
});
