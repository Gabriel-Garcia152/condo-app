import {
  ILoginInput,
  ICreateUserInput,
  IAuthResponse,
  IUser,
} from "@condo-app/shared-types";
import { api } from "../lib/axios";

/**
 * Realiza o login do usuário retornando os dados da sessão e o token JWT.
 */
export async function loginService(data: ILoginInput): Promise<IAuthResponse> {
  const response = await api.post<IAuthResponse>("/auth/login", data);
  return response.data;
}

/**
 * Registra um novo usuário no sistema.
 */
export async function registerService(
  data: ICreateUserInput
): Promise<IAuthResponse> {
  const response = await api.post<IAuthResponse>("/auth/register", data);
  return response.data;
}

/**
 * Retorna os dados do usuário autenticado a partir do token da sessão.
 */
export async function getMeService(): Promise<IUser> {
  const response = await api.get<IUser>("/users/me");
  return response.data;
}

/**
 * Desconecta o usuário do sistema, removendo o token armazenado.
 */
export function logoutService(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    document.cookie = "auth-token=; path=/; max-age=0";
  }
}
