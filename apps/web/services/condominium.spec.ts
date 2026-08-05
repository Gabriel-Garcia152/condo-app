import { getCondominium } from "./condominium";
import { api } from "@/lib/axios";

jest.mock("@/lib/axios", () => ({
  api: { get: jest.fn() },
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
