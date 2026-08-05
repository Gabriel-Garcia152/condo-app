import {
  listRequests,
  getRequest,
  createRequest,
  updateRequestStatus,
  deleteRequest,
} from "./requests";
import { api } from "@/lib/axios";

jest.mock("@/lib/axios", () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockRequest = {
  id: "req-1",
  title: "Torneira quebrada",
  status: "OPEN",
};

describe("listRequests", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca solicitações com filtros", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [mockRequest] });

    const result = await listRequests({ status: "OPEN", area: "COMUM" });

    expect(mockedApi.get).toHaveBeenCalledWith("/request", {
      params: { status: "OPEN", area: "COMUM" },
    });
    expect(result).toEqual([mockRequest]);
  });

  it("busca solicitações sem filtros", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [] });

    await listRequests();

    expect(mockedApi.get).toHaveBeenCalledWith("/request", { params: undefined });
  });
});

describe("getRequest", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca uma solicitação por id", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: mockRequest });

    const result = await getRequest("req-1");

    expect(mockedApi.get).toHaveBeenCalledWith("/request/req-1");
    expect(result).toEqual(mockRequest);
  });
});

describe("createRequest", () => {
  beforeEach(() => jest.clearAllMocks());

  it("cria uma solicitação", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockRequest });

    const result = await createRequest({ title: "Torneira quebrada" });

    expect(mockedApi.post).toHaveBeenCalledWith("/request", {
      title: "Torneira quebrada",
    });
    expect(result).toEqual(mockRequest);
  });
});

describe("updateRequestStatus", () => {
  beforeEach(() => jest.clearAllMocks());

  it("atualiza o status de uma solicitação", async () => {
    mockedApi.patch.mockResolvedValueOnce({ data: { ...mockRequest, status: "IN_PROGRESS" } });

    const result = await updateRequestStatus("req-1", { status: "IN_PROGRESS" });

    expect(mockedApi.patch).toHaveBeenCalledWith("/request/req-1/status", {
      status: "IN_PROGRESS",
    });
    expect(result.status).toBe("IN_PROGRESS");
  });
});

describe("deleteRequest", () => {
  beforeEach(() => jest.clearAllMocks());

  it("exclui uma solicitação", async () => {
    mockedApi.delete.mockResolvedValueOnce({ data: {} });

    await deleteRequest("req-1");

    expect(mockedApi.delete).toHaveBeenCalledWith("/request/req-1");
  });
});
