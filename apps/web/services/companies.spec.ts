import {
  listCompanies,
  searchCompanies,
  createCompany,
  updateCompany,
} from "./companies";
import { api } from "@/lib/axios";

jest.mock("@/lib/axios", () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockCompanies = [
  { id: "comp-1", name: "Alfa Manutenção", cnpj: "12345678000190" },
  { id: "comp-2", name: "Beta Obras", cnpj: "98765432000111" },
];

describe("listCompanies", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca o catálogo de empresas ordenado pelo backend", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: mockCompanies });

    const result = await listCompanies();

    expect(mockedApi.get).toHaveBeenCalledWith("/companies");
    expect(result).toEqual(mockCompanies);
  });

  it("devolve lista vazia quando não há empresas", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [] });

    await expect(listCompanies()).resolves.toEqual([]);
  });
});

describe("searchCompanies", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca empresas por nome ou CNPJ", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [mockCompanies[0]] });

    const result = await searchCompanies("alfa");

    expect(mockedApi.get).toHaveBeenCalledWith("/companies", {
      params: { search: "alfa" },
    });
    expect(result).toEqual([mockCompanies[0]]);
  });
});

describe("createCompany", () => {
  beforeEach(() => jest.clearAllMocks());

  it("cadastra uma empresa", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockCompanies[0] });
    const input = { name: "Alfa Manutenção", cnpj: "12345678000190" };

    const result = await createCompany(input);

    expect(mockedApi.post).toHaveBeenCalledWith("/companies", input);
    expect(result).toEqual(mockCompanies[0]);
  });
});

describe("updateCompany", () => {
  beforeEach(() => jest.clearAllMocks());

  it("atualiza os dados da empresa via PATCH", async () => {
    mockedApi.patch.mockResolvedValueOnce({ data: mockCompanies[0] });
    const input = { name: "Alfa Soluções" };

    const result = await updateCompany("comp-1", input);

    expect(mockedApi.patch).toHaveBeenCalledWith("/companies/comp-1", input);
    expect(result).toEqual(mockCompanies[0]);
  });
});