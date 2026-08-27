import {
  getCondominium,
  searchCondominiums,
  joinCondominium,
} from "./condominium";
import { api } from "@/lib/axios";

jest.mock("@/lib/axios", () => ({
  api: { get: jest.fn(), post: jest.fn() },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockCondominium = {
  id: "condo-1",
  name: "Condomínio Teste",
  address: "Rua das Flores, 100",
};

describe("getCondominium", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca um condomínio por id", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: mockCondominium });

    const result = await getCondominium("condo-1");

    expect(mockedApi.get).toHaveBeenCalledWith("/condominium/condo-1");
    expect(result).toEqual(mockCondominium);
  });
});

describe("searchCondominiums", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca condomínios por nome ou endereço", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [mockCondominium] });

    const result = await searchCondominiums("Rua das Flores");

    expect(mockedApi.get).toHaveBeenCalledWith("/condominium", {
      params: { search: "Rua das Flores" },
    });
    expect(result).toEqual([mockCondominium]);
  });
});

describe("joinCondominium", () => {
  beforeEach(() => jest.clearAllMocks());

  it("solicita entrada em um condomínio", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: { status: "PENDING" } });

    const result = await joinCondominium("condo-1");

    expect(mockedApi.post).toHaveBeenCalledWith("/condominium/condo-1/join");
    expect(result).toEqual({ status: "PENDING" });
  });
});
