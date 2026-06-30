import {
  ILoginInput,
  ICreateUserInput,
  IAuthResponse,
  IUser,
} from "@condo-app/shared-types";
import { apiClient } from "../lib/api-client";

/**
 * Realiza o login do usuário retornando os dados da sessão e o token JWT.
 */
export async function loginService(data: ILoginInput): Promise<IAuthResponse> {
  return apiClient<IAuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/**
 * Registra um novo usuário no sistema.
 */
export async function registerService(
  data: ICreateUserInput
): Promise<IAuthResponse> {
  return apiClient<IAuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/**
 * Retorna os dados do usuário autenticado a partir do token da sessão.
 */
export async function getMeService(): Promise<IUser> {
  return apiClient<IUser>("/users/me", {
    method: "GET",
  });
}

/**
 * Desconecta o usuário do sistema, removendo o token armazenado.
 */
export function logoutService(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem("token");
  }
}
