import { getRating, createRating } from "./ratings";
import { api } from "@/lib/axios";
import { CondominiumRole } from "@condo-app/shared-types";

jest.mock("@/lib/axios", () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockRating = {
  id: "rating-1",
  score: 5,
  comment: "Serviço excelente",
  createdAt: new Date(),
  requestId: "req-1",
  workerId: "worker-1",
  workerName: "Prestador X",
  authorId: "user-1",
  authorRole: CondominiumRole.RESIDENT,
};

describe("getRating", () => {
  beforeEach(() => jest.clearAllMocks());

  it("consulta a avaliação da solicitação", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: mockRating });

    const result = await getRating("req-1");

    expect(mockedApi.get).toHaveBeenCalledWith("/request/req-1/rating");
    expect(result).toEqual(mockRating);
  });

  it("devolve null quando ainda não há avaliação", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: null });

    await expect(getRating("req-1")).resolves.toBeNull();
  });
});

describe("createRating", () => {
  beforeEach(() => jest.clearAllMocks());

  it("registra a nota e o comentário", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockRating });

    const result = await createRating("req-1", {
      score: 5,
      comment: "Serviço excelente",
    });

    expect(mockedApi.post).toHaveBeenCalledWith("/request/req-1/rating", {
      score: 5,
      comment: "Serviço excelente",
    });
    expect(result.score).toBe(5);
  });

  it("envia só a nota quando não há comentário", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockRating });

    await createRating("req-1", { score: 3 });

    expect(mockedApi.post).toHaveBeenCalledWith("/request/req-1/rating", {
      score: 3,
    });
  });
});
