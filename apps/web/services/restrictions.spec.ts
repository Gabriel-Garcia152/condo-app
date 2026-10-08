import {
  listRestrictions,
  createRestriction,
  deleteRestriction,
  listRestrictionTargets,
} from "./restrictions";
import { api } from "@/lib/axios";

jest.mock("@/lib/axios", () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockRestriction = {
  id: "rest-1",
  condominiumId: "condo-1",
  companyId: null,
  workerId: "worker-1",
  workerName: "Prestador X",
  reason: "Relatos de atraso",
  createdAt: new Date(),
};

describe("listRestrictions", () => {
  beforeEach(() => jest.clearAllMocks());

  it("lista os bloqueios do condomínio", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [mockRestriction] });

    const result = await listRestrictions("condo-1");

    expect(mockedApi.get).toHaveBeenCalledWith(
      "/condominium/condo-1/restrictions"
    );
    expect(result).toEqual([mockRestriction]);
  });
});

describe("listRestrictionTargets", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca os alvos de bloqueio (prestadores e empresas)", async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: { workers: [], companies: [] },
    });

    const result = await listRestrictionTargets("condo-1");

    expect(mockedApi.get).toHaveBeenCalledWith(
      "/condominium/condo-1/restrictions/targets"
    );
    expect(result).toEqual({ workers: [], companies: [] });
  });
});

describe("createRestriction", () => {
  beforeEach(() => jest.clearAllMocks());

  it("bloqueia um prestador (alvo exclusivo)", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockRestriction });

    const result = await createRestriction("condo-1", {
      workerId: "worker-1",
      reason: "Relatos de atraso",
    });

    expect(mockedApi.post).toHaveBeenCalledWith(
      "/condominium/condo-1/restrictions",
      { workerId: "worker-1", reason: "Relatos de atraso" }
    );
    expect(result.id).toBe("rest-1");
  });

  it("bloqueia uma empresa", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockRestriction });

    await createRestriction("condo-1", { companyId: "comp-1" });

    expect(mockedApi.post).toHaveBeenCalledWith(
      "/condominium/condo-1/restrictions",
      { companyId: "comp-1" }
    );
  });
});

describe("deleteRestriction", () => {
  beforeEach(() => jest.clearAllMocks());

  it("remove um bloqueio do condomínio", async () => {
    mockedApi.delete.mockResolvedValueOnce({ data: {} });

    await deleteRestriction("condo-1", "rest-1");

    expect(mockedApi.delete).toHaveBeenCalledWith(
      "/condominium/condo-1/restrictions/rest-1"
    );
  });
});
