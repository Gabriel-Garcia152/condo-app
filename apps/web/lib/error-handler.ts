interface AxiosErrorLike {
  response?: {
    status?: number;
    data?: {
      message?: string | string[];
    };
  };
  message?: string;
  code?: string;
}

function isAxiosErrorLike(err: unknown): err is AxiosErrorLike {
  return (
    typeof err === "object" &&
    err !== null &&
    ("response" in err || "code" in err)
  );
}

const LOGIN_MESSAGES: Record<number, string> = {
  401: "E-mail ou senha incorretos. Verifique os dados e tente novamente.",
  429: "Muitas tentativas de login. Aguarde alguns segundos e tente novamente.",
};

const REGISTER_MESSAGES: Record<number, string> = {
  400: "Dados invalidos. Verifique as informacoes e tente novamente.",
  409: "Este e-mail ja esta cadastrado. Tente fazer login ou use outro e-mail.",
};

const DEFAULT_NETWORK =
  "Nao foi possivel conectar ao servidor. Verifique sua conexao e tente novamente.";
const DEFAULT_UNKNOWN =
  "Ocorreu um erro inesperado. Tente novamente mais tarde.";

const API_VALIDATION_FIELD_MAP: Record<string, string> = {
  email: "E-mail",
  password: "Senha",
  name: "Nome",
  condominiumId: "ID do Condominio",
};

function formatValidationMessage(msg: string): string {
  for (const [key, label] of Object.entries(API_VALIDATION_FIELD_MAP)) {
    if (msg.includes(key)) {
      return msg.replace(key, label);
    }
  }
  return msg;
}

function extractApiMessage(err: AxiosErrorLike): string | null {
  const data = err.response?.data;
  if (!data) return null;

  const msg = data.message;
  if (!msg) return null;

  if (Array.isArray(msg)) {
    return msg.map(formatValidationMessage).join(". ");
  }

  return formatValidationMessage(msg);
}

export function getErrorMessage(
  err: unknown,
  messages: Record<number, string>
): string {
  if (isAxiosErrorLike(err)) {
    if (err.code === "ERR_NETWORK" || !err.response) {
      return DEFAULT_NETWORK;
    }

    const status = err.response.status;

    if (status === 400) {
      const apiMsg = extractApiMessage(err);
      if (apiMsg) return apiMsg;
    }

    if (status && status in messages) {
      return messages[status];
    }

    const apiMsg = extractApiMessage(err);
    if (apiMsg) return apiMsg;
  }

  return DEFAULT_UNKNOWN;
}

const CREATE_REQUEST_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  403: "Você não tem permissão para criar solicitações neste condomínio.",
};

const UPDATE_REQUEST_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  403: "Você não tem permissão para editar esta solicitação.",
};

const JOIN_CONDOMINIUM_MESSAGES: Record<number, string> = {
  403: "Você já pertence a um condomínio ou não pode solicitar entrada.",
  404: "Condomínio não encontrado. Tente novamente.",
  429: "Muitas tentativas. Aguarde alguns segundos e tente novamente.",
};

const UPDATE_ACCESS_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  403: "Você não tem permissão para gerenciar este morador.",
  404: "Morador ou vínculo com o condomínio não encontrado.",
};

const UPDATE_CONDOMINIUM_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  403: "Você não tem permissão para editar este condomínio.",
  404: "Condomínio não encontrado. Ele pode ter sido removido.",
  409: "Já existe um condomínio cadastrado com este CNPJ.",
};

const UPDATE_COMPANY_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  403: "Você não tem permissão para editar esta empresa.",
  404: "Empresa não encontrada. Ela pode ter sido removida.",
  409: "Já existe uma empresa cadastrada com este CNPJ.",
};

const EMAIL_NOT_CONFIRMED_HINT = "ainda não confirmado";

export function getLoginErrorMessage(err: unknown): string {
  if (isAxiosErrorLike(err)) {
    if (err.code === "ERR_NETWORK" || !err.response) {
      return DEFAULT_NETWORK;
    }

    const apiMsg = extractApiMessage(err);
    if (apiMsg?.includes(EMAIL_NOT_CONFIRMED_HINT)) return apiMsg;
  }
  return getErrorMessage(err, LOGIN_MESSAGES);
}

export function getRegisterErrorMessage(err: unknown): string {
  return getErrorMessage(err, REGISTER_MESSAGES);
}

export function getCreateRequestErrorMessage(err: unknown): string {
  return getErrorMessage(err, CREATE_REQUEST_MESSAGES);
}

export function getUpdateRequestErrorMessage(err: unknown): string {
  return getErrorMessage(err, UPDATE_REQUEST_MESSAGES);
}

export function getJoinCondominiumErrorMessage(err: unknown): string {
  return getErrorMessage(err, JOIN_CONDOMINIUM_MESSAGES);
}

export function getUpdateAccessErrorMessage(err: unknown): string {
  return getErrorMessage(err, UPDATE_ACCESS_MESSAGES);
}

export function getUpdateCondominiumErrorMessage(err: unknown): string {
  return getErrorMessage(err, UPDATE_CONDOMINIUM_MESSAGES);
}

export function getUpdateCompanyErrorMessage(err: unknown): string {
  return getErrorMessage(err, UPDATE_COMPANY_MESSAGES);
}
