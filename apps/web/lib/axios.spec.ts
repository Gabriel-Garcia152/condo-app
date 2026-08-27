jest.mock("axios", () => {
  const actual = jest.requireActual<typeof import("axios")>("axios");
  const handlers: Array<{ fulfilled: unknown; rejected: unknown }> = [];
  const instance = {
    post: jest.fn(),
    interceptors: {
      response: {
        use: jest.fn((fulfilled: unknown, rejected: unknown) => {
          handlers.push({ fulfilled, rejected });
        }),
      },
    },
  };
  return {
    ...actual,
    create: jest.fn(() => instance),
  };
});

function make401() {
  return { response: { status: 401 }, message: "Unauthorized" };
}

function setWindow(pathname: string) {
  const hrefSetter = jest.fn();
  Object.defineProperty(globalThis, "window", {
    value: {
      location: {
        pathname,
        set href(_value: string) {
          hrefSetter();
        },
      },
    },
    configurable: true,
    writable: true,
  });
  return hrefSetter;
}

describe("lib/axios", () => {
  let createMock: jest.Mock;
  let instance: { post: jest.Mock; interceptors: { response: { use: jest.Mock } } };
  let rejectedHandler: (error: unknown) => Promise<never>;

  beforeEach(() => {
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const axios = require("axios");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const axiosLib = require("./axios");
    createMock = axios.create as jest.Mock;
    instance = createMock.mock.results[0].value;
    rejectedHandler =
      (instance.interceptors.response.use as jest.Mock).mock.calls[0][1];
    Object.defineProperty(globalThis, "window", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    void axiosLib;
  });

  it("cria o cliente com baseURL /api e withCredentials", () => {
    expect(createMock).toHaveBeenCalledWith({
      baseURL: "/api",
      withCredentials: true,
    });
  });

  it("rejeita erros que não são 401", async () => {
    const error = new Error("Network Error");
    await expect(rejectedHandler(error)).rejects.toBe(error);
  });

  it("rejeita 401 quando window não está disponível", async () => {
    const error = make401();
    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).not.toHaveBeenCalled();
  });

  it("não redireciona em páginas de autenticação", async () => {
    setWindow("/login");
    const error = make401();

    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).not.toHaveBeenCalled();
  });

  it("chama logout e redireciona para /login em 401 fora da página de auth", async () => {
    setWindow("/dashboard");
    instance.post.mockResolvedValueOnce({ data: {} });
    const error = make401();

    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).toHaveBeenCalledWith("/auth/logout");
  });

  it("redireciona para /login mesmo se o logout falhar", async () => {
    const hrefSetter = setWindow("/requests");
    instance.post.mockRejectedValueOnce(new Error("Network Error"));
    const error = make401();

    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(hrefSetter).toHaveBeenCalled();
  });

  it("redireciona apenas uma vez em múltiplos 401", async () => {
    const hrefSetter = setWindow("/requests");
    instance.post.mockResolvedValue({ data: {} });
    const error = make401();

    await rejectedHandler(error).catch(() => undefined);
    await rejectedHandler(error).catch(() => undefined);

    expect(hrefSetter).toHaveBeenCalledTimes(1);
  });
});
