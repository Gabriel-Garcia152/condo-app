import {
  ILoginInput,
  ICreateUserInput,
  IAuthResponse,
  IRegisterResult,
  IForgotPasswordInput,
  IResetPasswordInput,
  IVerifyEmailInput,
  IUser,
} from "@condo-app/shared-types";
import { api } from "../lib/axios";

/**
 * Realiza o login do usuário retornando os dados da sessão e os tokens.
 */
export async function loginService(data: ILoginInput): Promise<IAuthResponse> {
  const response = await api.post<IAuthResponse>("/auth/login", data);
  return response.data;
}

/**
 * Registra um novo usuário. A conta fica pendente até a confirmação do e-mail.
 */
export async function registerService(
  data: ICreateUserInput
): Promise<IRegisterResult> {
  const response = await api.post<IRegisterResult>("/auth/register", data);
  return response.data;
}

/**
 * Confirma o e-mail usando o OTP recebido por e-mail e retorna a sessão.
 */
export async function verifyEmailService(
  data: IVerifyEmailInput
): Promise<IAuthResponse> {
  const response = await api.post<IAuthResponse>("/auth/verify-email", data);
  return response.data;
}

/**
 * Solicita o envio do link de recuperação de senha.
 */
export async function forgotPasswordService(
  data: IForgotPasswordInput
): Promise<{ message: string }> {
  const response = await api.post<{ message: string }>(
    "/auth/forgot-password",
    data
  );
  return response.data;
}

/**
 * Redefine a senha usando o OTP de recuperação.
 */
export async function resetPasswordService(
  data: IResetPasswordInput
): Promise<{ message: string }> {
  const response = await api.post<{ message: string }>(
    "/auth/reset-password",
    data
  );
  return response.data;
}

/**
 * Reenvia o e-mail de confirmação da conta.
 */
export async function resendConfirmationService(
  data: IForgotPasswordInput
): Promise<{ message: string }> {
  const response = await api.post<{ message: string }>(
    "/auth/resend-confirmation",
    data
  );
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
    window.location.replace("/login");
  }
}