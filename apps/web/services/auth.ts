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
 * Retorna os dados do usuário autenticado a partir do cookie da sessão.
 */
export async function getMeService(): Promise<IUser> {
  const response = await api.get<IUser>("/users/me");
  return response.data;
}

/**
 * Encerra a sessão do usuário via backend e redireciona para /login.
 */
export async function logoutService(): Promise<void> {
  await api.post("/auth/logout");
  if (typeof window !== "undefined") {
    window.location.href = "/login";
  }
}
