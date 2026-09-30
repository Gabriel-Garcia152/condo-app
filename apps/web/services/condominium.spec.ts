import {
  getCondominium,
  getCondominiumDetails,
  searchCondominiums,
  createCondominium,
  updateCondominium,
  joinCondominium,
} from "./condominium";
import { api } from "@/lib/axios";

jest.mock("@/lib/axios", () => ({
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockCondominium = {
  id: "condo-1",
  name: "Condomínio Teste",
  address: "Rua das Flores, 100",
};

const mockCondominiumDetails = {
  ...mockCondominium,
  cnpj: "12345678000195",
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

describe("getCondominiumDetails", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca os detalhes autenticados, incluindo o CNPJ", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: mockCondominiumDetails });

    const result = await getCondominiumDetails("condo-1");

    expect(mockedApi.get).toHaveBeenCalledWith("/condominium/condo-1/details");
    expect(result).toEqual(mockCondominiumDetails);
  });
});

describe("createCondominium", () => {
  beforeEach(() => jest.clearAllMocks());

  it("cadastra um condomínio", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockCondominium });
    const input = {
      name: "Condomínio Teste",
      cnpj: "12345678000195",
      address: "Rua das Flores, 100",
    };

    const result = await createCondominium(input);

    expect(mockedApi.post).toHaveBeenCalledWith("/condominium", input);
    expect(result).toEqual(mockCondominium);
  });
});

describe("updateCondominium", () => {
  beforeEach(() => jest.clearAllMocks());

  it("atualiza as informações do condomínio via PATCH", async () => {
    mockedApi.patch.mockResolvedValueOnce({ data: mockCondominiumDetails });
    const input = { name: "Condomínio Renomeado" };

    const result = await updateCondominium("condo-1", input);

    expect(mockedApi.patch).toHaveBeenCalledWith("/condominium/condo-1", input);
    expect(result).toEqual(mockCondominiumDetails);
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
