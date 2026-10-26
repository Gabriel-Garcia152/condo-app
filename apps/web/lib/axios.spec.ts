jest.mock("axios", () => {
  const handlers: Array<{ fulfilled: unknown; rejected: unknown }> = [];
  const instance = Object.assign(
    jest.fn(() => Promise.resolve({ data: {} })),
    {
      post: jest.fn(() => Promise.resolve({ data: {} })),
      interceptors: {
        response: {
          use: jest.fn((fulfilled: unknown, rejected: unknown) => {
            handlers.push({ fulfilled, rejected });
          }),
        },
      },
    }
  );
  return {
    create: jest.fn(() => instance),
  };
});

function make401(config?: Record<string, unknown>) {
  return {
    config,
    response: { status: 401 },
    message: "Unauthorized",
  };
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
  let instance: {
    post: jest.Mock;
    interceptors: { response: { use: jest.Mock } };
  } & jest.Mock;
  let rejectedHandler: (error: unknown) => Promise<unknown>;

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

  it("cria os clientes com baseURL /api e withCredentials", () => {
    expect(createMock).toHaveBeenCalledWith({
      baseURL: "/api",
      withCredentials: true,
    });
  });

  it("rejeita erros que não são 401", async () => {
    const error = new Error("Network Error");
    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).not.toHaveBeenCalled();
  });

  it("rejeita 401 quando window não está disponível", async () => {
    const error = make401();
    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).not.toHaveBeenCalled();
  });

  it("não tenta refresh em páginas de autenticação", async () => {
    setWindow("/login");
    const error = make401({ url: "/users/me" });

    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).not.toHaveBeenCalled();
  });

  it("não redireciona nem tenta refresh na landing pública", async () => {
    const hrefSetter = setWindow("/");
    const error = make401({ url: "/users/me" });

    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).not.toHaveBeenCalled();
    expect(hrefSetter).not.toHaveBeenCalled();
  });

  it("tenta refresh e reexecuta a requisição original em 401", async () => {
    setWindow("/dashboard");
    instance.post.mockResolvedValueOnce({ data: {} });
    const config = { url: "/users/me", _retry: undefined };
    const error = make401(config);

    const result = await rejectedHandler(error);

    expect(instance.post).toHaveBeenCalledWith("/auth/refresh");
    expect(instance).toHaveBeenCalledWith(config);
    expect(result).toEqual({ data: {} });
  });

  it("não tenta refresh de novo quando a requisição já foi reaproveitada", async () => {
    const hrefSetter = setWindow("/dashboard");
    const error = make401({ url: "/users/me", _retry: true });

    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).not.toHaveBeenCalled();
    expect(hrefSetter).toHaveBeenCalled();
  });

  it("compartilha um único refresh entre múltiplos 401 simultâneos", async () => {
    setWindow("/dashboard");
    let resolveRefresh!: (value: unknown) => void;
    instance.post.mockImplementation(
      jest.fn((url: string) =>
        url === "/auth/refresh"
          ? new Promise((res) => {
              resolveRefresh = res;
            })
          : Promise.resolve({ data: {} })
      )
    );

    const p1 = rejectedHandler(make401({ url: "/a" }));
    const p2 = rejectedHandler(make401({ url: "/b" }));

    expect(instance.post).toHaveBeenCalledTimes(1);

    resolveRefresh({ data: {} });

    await expect(p1).resolves.toEqual({ data: {} });
    await expect(p2).resolves.toEqual({ data: {} });
  });

  it("faz logout e redireciona para /login quando o refresh falha", async () => {
    const hrefSetter = setWindow("/requests");
    instance.post.mockRejectedValueOnce(new Error("Unauthorized"));
    const error = make401({ url: "/users/me" });

    await expect(rejectedHandler(error)).rejects.toBe(error);
    expect(instance.post).toHaveBeenCalledWith("/auth/logout");
    expect(hrefSetter).toHaveBeenCalled();
  });

  it("redireciona apenas uma vez em múltiplos 401 com refresh falho", async () => {
    const hrefSetter = setWindow("/requests");
    instance.post.mockRejectedValueOnce(new Error("Network Error"));
    const error = make401({ url: "/users/me" });

    await rejectedHandler(error).catch(() => undefined);
    await rejectedHandler(error).catch(() => undefined);

    expect(hrefSetter).toHaveBeenCalledTimes(1);
  });
});