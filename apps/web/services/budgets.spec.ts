import {
  listBudgets,
  createBudget,
  updateBudget,
  deleteBudget,
  approveBudget,
} from "./budgets";
import { api } from "@/lib/axios";
import { BudgetStatus, ServiceArea } from "@condo-app/shared-types";

jest.mock("@/lib/axios", () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockBudget = {
  id: "budget-1",
  price: 450,
  estimatedDays: 3,
  startDate: "2026-11-01",
  description: "Mão de obra + material",
  status: BudgetStatus.SUBMITTED,
  createdAt: new Date(),
  requestId: "req-1",
  workerId: "worker-1",
  workerName: "Prestador X",
  workerPhone: "11999990000",
  workerTrade: ServiceArea.HYDRAULIC,
  workerRatingAvg: 4.5,
  workerRatingCount: 7,
  workerCompanyId: "comp-1",
  workerCompanyName: "Alfa Manutenção",
};

describe("listBudgets", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca os orçamentos da solicitação", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [mockBudget] });

    const result = await listBudgets("req-1");

    expect(mockedApi.get).toHaveBeenCalledWith("/request/req-1/budgets");
    expect(result).toEqual([mockBudget]);
  });
});

describe("createBudget", () => {
  beforeEach(() => jest.clearAllMocks());

  it("envia a própria proposta", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockBudget });

    const input = {
      price: 450,
      estimatedDays: 3,
      startDate: "2026-11-01",
      description: "Mão de obra + material",
    };
    const result = await createBudget("req-1", input);

    expect(mockedApi.post).toHaveBeenCalledWith(
      "/request/req-1/budgets",
      input
    );
    expect(result.price).toBe(450);
  });

  it("envia sem data de início quando omitida", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockBudget });

    await createBudget("req-1", {
      price: 100,
      estimatedDays: 1,
      description: "x",
    });

    expect(mockedApi.post).toHaveBeenCalledWith("/request/req-1/budgets", {
      price: 100,
      estimatedDays: 1,
      description: "x",
    });
  });
});

describe("updateBudget", () => {
  beforeEach(() => jest.clearAllMocks());

  it("atualiza a própria proposta", async () => {
    mockedApi.patch.mockResolvedValueOnce({
      data: { ...mockBudget, price: 500 },
    });

    const result = await updateBudget("budget-1", { price: 500 });

    expect(mockedApi.patch).toHaveBeenCalledWith("/budgets/budget-1", {
      price: 500,
    });
    expect(result.price).toBe(500);
  });
});

describe("deleteBudget", () => {
  beforeEach(() => jest.clearAllMocks());

  it("retira a própria proposta", async () => {
    mockedApi.delete.mockResolvedValueOnce({ data: {} });

    await deleteBudget("budget-1");

    expect(mockedApi.delete).toHaveBeenCalledWith("/budgets/budget-1");
  });
});

describe("approveBudget", () => {
  beforeEach(() => jest.clearAllMocks());

  it("aprova uma proposta e devolve vazio", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: {} });

    await approveBudget("req-1", "budget-1");

    expect(mockedApi.post).toHaveBeenCalledWith(
      "/request/req-1/budgets/budget-1/approve"
    );
  });
});
