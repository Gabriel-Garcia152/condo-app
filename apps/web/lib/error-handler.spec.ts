import {
  getCreateRequestErrorMessage,
  getRegisterErrorMessage,
  getUpdateRequestErrorMessage,
  getJoinCondominiumErrorMessage,
  getUpdateAccessErrorMessage,
} from "./error-handler";

describe("getCreateRequestErrorMessage", () => {
  it("retorna mensagem padrão para 400 sem detalhes", () => {
    const err = { response: { status: 400, data: {} } };
    expect(getCreateRequestErrorMessage(err)).toBe(
      "Dados inválidos. Verifique as informações e tente novamente.",
    );
  });

  it("retorna mensagem de permissão para 403", () => {
    const err = { response: { status: 403, data: { message: "Forbidden" } } };
    expect(getCreateRequestErrorMessage(err)).toBe(
      "Você não tem permissão para criar solicitações neste condomínio.",
    );
  });

  it("usa a mensagem da API para 400 com array de erros", () => {
    const err = {
      response: { status: 400, data: { message: ["title must not be empty"] } },
    };
    expect(getCreateRequestErrorMessage(err)).toBe("title must not be empty");
  });

  it("usa a mensagem da API para status fora do mapa", () => {
    const err = {
      response: { status: 422, data: { message: "Unprocessable entity" } },
    };
    expect(getCreateRequestErrorMessage(err)).toBe("Unprocessable entity");
  });

  it("retorna mensagem de rede para ERR_NETWORK", () => {
    expect(getCreateRequestErrorMessage({ code: "ERR_NETWORK" })).toBe(
      "Nao foi possivel conectar ao servidor. Verifique sua conexao e tente novamente.",
    );
  });

  it("retorna mensagem genérica para erros desconhecidos", () => {
    expect(getCreateRequestErrorMessage(new Error("boom"))).toBe(
      "Ocorreu um erro inesperado. Tente novamente mais tarde.",
    );
  });
});

describe("getRegisterErrorMessage", () => {
  it("formata mensagem de campo não-array", () => {
    const err = {
      response: { status: 400, data: { message: "password must be strong" } },
    };
    expect(getRegisterErrorMessage(err)).toBe("Senha must be strong");
  });

  it("mantém a mensagem quando o campo não é mapeado", () => {
    const err = {
      response: { status: 400, data: { message: "some custom message" } },
    };
    expect(getRegisterErrorMessage(err)).toBe("some custom message");
  });
});

describe("getUpdateRequestErrorMessage", () => {
  it("retorna mensagem de permissão para 403", () => {
    const err = { response: { status: 403, data: { message: "Forbidden" } } };
    expect(getUpdateRequestErrorMessage(err)).toBe(
      "Você não tem permissão para editar esta solicitação.",
    );
  });

  it("retorna mensagem padrão para 400 sem detalhes", () => {
    const err = { response: { status: 400, data: {} } };
    expect(getUpdateRequestErrorMessage(err)).toBe(
      "Dados inválidos. Verifique as informações e tente novamente.",
    );
  });

  it("usa a mensagem da API quando não há mapa", () => {
    const err = {
      response: { status: 422, data: { message: "Unprocessable entity" } },
    };
    expect(getUpdateRequestErrorMessage(err)).toBe("Unprocessable entity");
  });
});

describe("getJoinCondominiumErrorMessage", () => {
  it("retorna mensagem de permissão para 403", () => {
    const err = { response: { status: 403, data: {} } };
    expect(getJoinCondominiumErrorMessage(err)).toBe(
      "Você já pertence a um condomínio ou não pode solicitar entrada.",
    );
  });

  it("retorna mensagem de condomínio não encontrado para 404", () => {
    const err = { response: { status: 404, data: {} } };
    expect(getJoinCondominiumErrorMessage(err)).toBe(
      "Condomínio não encontrado. Tente novamente.",
    );
  });

  it("retorna mensagem de limite de tentativas para 429", () => {
    const err = { response: { status: 429, data: {} } };
    expect(getJoinCondominiumErrorMessage(err)).toBe(
      "Muitas tentativas. Aguarde alguns segundos e tente novamente.",
    );
  });
});

describe("getUpdateAccessErrorMessage", () => {
  it("retorna mensagem de permissão para 403", () => {
    const err = { response: { status: 403, data: {} } };
    expect(getUpdateAccessErrorMessage(err)).toBe(
      "Você não tem permissão para gerenciar este morador.",
    );
  });

  it("retorna mensagem de morador não encontrado para 404", () => {
    const err = { response: { status: 404, data: {} } };
    expect(getUpdateAccessErrorMessage(err)).toBe(
      "Morador ou vínculo com o condomínio não encontrado.",
    );
  });

  it("retorna mensagem padrão para 400 sem detalhes", () => {
    const err = { response: { status: 400, data: {} } };
    expect(getUpdateAccessErrorMessage(err)).toBe(
      "Dados inválidos. Verifique as informações e tente novamente.",
    );
  });
});
