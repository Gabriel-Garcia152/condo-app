import { apiClient } from "./api-client";

const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

function responseStub(overrides: Partial<Response> = {}): Response {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    json: jest.fn().mockResolvedValue({ id: "1" }),
    ...overrides,
  } as unknown as Response;
}

function setLocalStorage(token: string | null) {
  Object.defineProperty(globalThis, "localStorage", {
    value: { getItem: jest.fn().mockReturnValue(token) },
    configurable: true,
    writable: true,
  });
}

function getFetchCall() {
  return mockFetch.mock.calls[0] as [string, RequestInit];
}

describe("apiClient", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: undefined,
      configurable: true,
      writable: true,
    });
  });

  it("chama fetch com a URL prefixada por /api", async () => {
    mockFetch.mockResolvedValue(responseStub());

    await apiClient("/request");

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(getFetchCall()[0]).toBe("/api/request");
  });

  it("adiciona a barra inicial quando ausente", async () => {
    mockFetch.mockResolvedValue(responseStub());

    await apiClient("request");

    expect(getFetchCall()[0]).toBe("/api/request");
  });

  it("define Content-Type json por padrão", async () => {
    mockFetch.mockResolvedValue(responseStub());

    await apiClient("/request", { method: "POST", body: "{}" });

    const headers = new Headers(getFetchCall()[1].headers);
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("não define Content-Type quando o body é FormData", async () => {
    mockFetch.mockResolvedValue(responseStub());

    await apiClient("/attachments", {
      method: "POST",
      body: new FormData(),
    });

    const headers = new Headers(getFetchCall()[1].headers);
    expect(headers.has("Content-Type")).toBe(false);
  });

  it("adiciona o token do localStorage como Bearer no cliente", async () => {
    Object.defineProperty(globalThis, "window", {
      value: {},
      configurable: true,
      writable: true,
    });
    setLocalStorage("jwt-token");
    mockFetch.mockResolvedValue(responseStub());

    await apiClient("/me");

    const headers = new Headers(getFetchCall()[1].headers);
    expect(headers.get("Authorization")).toBe("Bearer jwt-token");
  });

  it("não sobrescreve um Authorization existente", async () => {
    Object.defineProperty(globalThis, "window", {
      value: {},
      configurable: true,
      writable: true,
    });
    setLocalStorage("jwt-token");
    mockFetch.mockResolvedValue(responseStub());

    await apiClient("/me", { headers: { Authorization: "Bearer custom" } });

    const headers = new Headers(getFetchCall()[1].headers);
    expect(headers.get("Authorization")).toBe("Bearer custom");
  });

  it("retorna os dados JSON em caso de sucesso", async () => {
    mockFetch.mockResolvedValue(
      responseStub({ json: jest.fn().mockResolvedValue({ id: "1" }) }),
    );

    const result = await apiClient<{ id: string }>("/request/1");

    expect(result).toEqual({ id: "1" });
  });

  it("retorna objeto vazio para respostas 204", async () => {
    mockFetch.mockResolvedValue(
      responseStub({ status: 204, json: jest.fn() }),
    );

    await expect(apiClient("/request/1")).resolves.toEqual({});
  });

  it("lança erro com a mensagem da API quando é array", async () => {
    mockFetch.mockResolvedValue(
      responseStub({
        ok: false,
        status: 400,
        statusText: "Bad Request",
        json: jest
          .fn()
          .mockResolvedValue({ message: ["a inválido", "b inválido"] }),
      }),
    );

    await expect(apiClient("/request")).rejects.toThrow("a inválido, b inválido");
  });

  it("lança erro com a mensagem única da API", async () => {
    mockFetch.mockResolvedValue(
      responseStub({
        ok: false,
        status: 400,
        statusText: "Bad Request",
        json: jest.fn().mockResolvedValue({ message: "dados inválidos" }),
      }),
    );

    await expect(apiClient("/request")).rejects.toThrow("dados inválidos");
  });

  it("lança erro HTTP padrão quando o JSON do erro é inválido", async () => {
    mockFetch.mockResolvedValue(
      responseStub({
        ok: false,
        status: 500,
        statusText: "Internal Server Error",
        json: jest.fn().mockRejectedValue(new Error("invalid json")),
      }),
    );

    await expect(apiClient("/request")).rejects.toThrow(
      "Erro HTTP 500: Internal Server Error",
    );
  });

  it("lança erro HTTP padrão quando a resposta de erro não tem mensagem", async () => {
    mockFetch.mockResolvedValue(
      responseStub({
        ok: false,
        status: 403,
        statusText: "Forbidden",
        json: jest.fn().mockResolvedValue({}),
      }),
    );

    await expect(apiClient("/request")).rejects.toThrow(
      "Erro HTTP 403: Forbidden",
    );
  });
});
