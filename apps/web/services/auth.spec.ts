import {
  loginService,
  registerService,
  getMeService,
  logoutService,
} from "./auth";
import { api } from "../lib/axios";
import {
  getLoginErrorMessage,
  getRegisterErrorMessage,
} from "../lib/error-handler";

jest.mock("../lib/axios", () => ({
  api: {
    post: jest.fn(),
    get: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockAuthResponse = {
  access_token: "eyJhbGciOiJIUzI1NiJ9.token",
  user: {
    id: "550e8400-e29b-41d4-a716-446655440000",
    name: "Test User",
    email: "test@condo.app",
    role: "RESIDENT" as const,
    condominiumId: "4b0be639-7384-4ca8-90be-2cf1fcdb2612",
  },
};

const mockUser = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  name: "Test User",
  email: "test@condo.app",
  role: "RESIDENT" as const,
  condominiumId: "4b0be639-7384-4ca8-90be-2cf1fcdb2612",
};

describe("loginService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("retorna IAuthResponse no login bem-sucedido", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockAuthResponse });

    const result = await loginService({
      email: "test@condo.app",
      password: "123456",
    });

    expect(mockedApi.post).toHaveBeenCalledWith("/auth/login", {
      email: "test@condo.app",
      password: "123456",
    });
    expect(result).toEqual(mockAuthResponse);
    expect(result.access_token).toBeTruthy();
    expect(result.user.email).toBe("test@condo.app");
  });

  it("propaga erro 401 da API", async () => {
    const error = {
      response: {
        status: 401,
        data: { message: "Credenciais invalidas", statusCode: 401 },
      },
    };
    mockedApi.post.mockRejectedValueOnce(error);

    await expect(
      loginService({ email: "wrong@condo.app", password: "wrong" })
    ).rejects.toMatchObject(error);
  });

  it("propaga erro de rede", async () => {
    const error = new Error("Network Error");
    mockedApi.post.mockRejectedValueOnce(error);

    await expect(
      loginService({ email: "test@condo.app", password: "123456" })
    ).rejects.toThrow("Network Error");
  });
});

describe("registerService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("retorna IAuthResponse no registro bem-sucedido", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockAuthResponse });

    const input = {
      name: "Test User",
      email: "test@condo.app",
      password: "123456",
      role: "RESIDENT" as const,
      condominiumId: "4b0be639-7384-4ca8-90be-2cf1fcdb2612",
    };

    const result = await registerService(input);

    expect(mockedApi.post).toHaveBeenCalledWith("/auth/register", input);
    expect(result).toEqual(mockAuthResponse);
  });

  it("propaga erro 409 (email duplicado)", async () => {
    const error = {
      response: {
        status: 409,
        data: { message: "E-mail ja cadastrado", statusCode: 409 },
      },
    };
    mockedApi.post.mockRejectedValueOnce(error);

    await expect(
      registerService({
        name: "Test",
        email: "existing@condo.app",
        password: "123456",
        role: "RESIDENT",
        condominiumId: "4b0be639-7384-4ca8-90be-2cf1fcdb2612",
      })
    ).rejects.toMatchObject(error);
  });

  it("propaga erro 400 (validacao)", async () => {
    const error = {
      response: {
        status: 400,
        data: {
          message: ["condominiumId must be a UUID"],
          error: "Bad Request",
          statusCode: 400,
        },
      },
    };
    mockedApi.post.mockRejectedValueOnce(error);

    await expect(
      registerService({
        name: "Test",
        email: "test@condo.app",
        password: "123456",
        role: "RESIDENT",
        condominiumId: "invalid",
      })
    ).rejects.toMatchObject(error);
  });
});

describe("getMeService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("retorna dados do usuario autenticado", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: mockUser });

    const result = await getMeService();

    expect(mockedApi.get).toHaveBeenCalledWith("/users/me");
    expect(result).toEqual(mockUser);
  });
});

describe("logoutService", () => {
  const mockRemoveItem = jest.fn();

  beforeAll(() => {
    Object.defineProperty(globalThis, "window", {
      value: {},
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: { removeItem: mockRemoveItem },
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, "document", {
      value: { cookie: "" },
      writable: true,
      configurable: true,
    });
  });

  beforeEach(() => {
    mockRemoveItem.mockClear();
  });

  it("remove token e user do localStorage e limpa cookie", () => {
    logoutService();

    expect(mockRemoveItem).toHaveBeenCalledWith("token");
    expect(mockRemoveItem).toHaveBeenCalledWith("user");
  });
});

describe("getLoginErrorMessage", () => {
  it("retorna mensagem especifica para 401", () => {
    const err = {
      response: { status: 401, data: { message: "Unauthorized" } },
    };
    expect(getLoginErrorMessage(err)).toBe(
      "E-mail ou senha incorretos. Verifique os dados e tente novamente."
    );
  });

  it("retorna mensagem especifica para 429 (rate limit)", () => {
    const err = {
      response: { status: 429, data: { message: "Too Many Requests" } },
    };
    expect(getLoginErrorMessage(err)).toBe(
      "Muitas tentativas de login. Aguarde alguns segundos e tente novamente."
    );
  });

  it("retorna mensagem de rede quando nao ha response", () => {
    const err = { code: "ERR_NETWORK", message: "Network Error" };
    expect(getLoginErrorMessage(err)).toBe(
      "Nao foi possivel conectar ao servidor. Verifique sua conexao e tente novamente."
    );
  });

  it("retorna mensagem generica para erros desconhecidos", () => {
    expect(getLoginErrorMessage(null)).toBe(
      "Ocorreu um erro inesperado. Tente novamente mais tarde."
    );
    expect(getLoginErrorMessage("string error")).toBe(
      "Ocorreu um erro inesperado. Tente novamente mais tarde."
    );
  });
});

describe("getRegisterErrorMessage", () => {
  it("retorna mensagem especifica para 409 (conflito)", () => {
    const err = {
      response: { status: 409, data: { message: "Conflict" } },
    };
    expect(getRegisterErrorMessage(err)).toBe(
      "Este e-mail ja esta cadastrado. Tente fazer login ou use outro e-mail."
    );
  });

  it("retorna mensagem para 400 com array de erros", () => {
    const err = {
      response: {
        status: 400,
        data: {
          message: [
            "condominiumId must be a UUID",
            "password must be longer than or equal to 6 characters",
          ],
        },
      },
    };
    const msg = getRegisterErrorMessage(err);
    expect(msg).toContain("ID do Condominio");
    expect(msg).toContain("Senha");
  });

  it("retorna mensagem de rede quando nao ha conexao", () => {
    const err = new Error("Network Error");
    expect(getRegisterErrorMessage(err)).toBe(
      "Ocorreu um erro inesperado. Tente novamente mais tarde."
    );
  });
});
