import { getMe, updateMe } from "./users";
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
