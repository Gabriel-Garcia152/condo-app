"use client";

import { useState } from "react";
import {
  EnvelopeSimple,
  LockSimple,
  User,
  Eye,
  EyeSlash,
  WarningCircle,
  CheckCircle,
} from "@phosphor-icons/react";
import type { ICreateUserInput } from "@condo-app/shared-types";
import { getRegisterErrorMessage } from "@/lib/error-handler";
import { useAuth } from "@/providers/auth-context";
import { resendConfirmationService } from "@/services/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CondominiumSearch } from "@/components/condominium/condominium-search";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function RegisterForm() {
  const { register } = useAuth();
  const [formData, setFormData] = useState<{
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    condominiumId?: string;
  }>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [registeredMessage, setRegisteredMessage] = useState<string | null>(
    null
  );
  const [isResending, setIsResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setConfirmError(null);

    if (formData.password !== formData.confirmPassword) {
      setConfirmError("As senhas não coincidem.");
      return;
    }

    setIsLoading(true);

    try {
      const payload: ICreateUserInput = {
        name: formData.name,
        email: formData.email,
        password: formData.password,
        role: "RESIDENT",
        ...(formData.condominiumId
          ? { condominiumId: formData.condominiumId }
          : {}),
      };
      const result = await register(payload);
      setRegisteredEmail(result.email);
      setRegisteredMessage(result.message);
    } catch (err: unknown) {
      setFormError(getRegisterErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (!registeredEmail) return;
    setResendError(null);
    setResendSuccess(false);
    setIsResending(true);

    try {
      await resendConfirmationService({ email: registeredEmail });
      setResendSuccess(true);
    } catch (err: unknown) {
      setResendError(
        getRegisterErrorMessage(err)
      );
    } finally {
      setIsResending(false);
    }
  };

  if (registeredEmail) {
    return (
      <Card className="w-full max-w-md backdrop-blur-md bg-white/90 border border-zinc-200/50 shadow-2xl shadow-zinc-200/30 dark:bg-zinc-950/85 dark:border-zinc-800/50 dark:shadow-black/50">
        <CardHeader className="space-y-3 text-center pb-4">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
            <CheckCircle size={26} weight="duotone" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Verifique seu e-mail
          </CardTitle>
          <CardDescription className="text-zinc-500 dark:text-zinc-400">
            {registeredMessage}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-center pb-2">
          <div className="rounded-xl bg-zinc-50 border border-zinc-200 px-4 py-3 text-sm font-semibold text-zinc-700 dark:bg-zinc-900/60 dark:border-zinc-800 dark:text-zinc-300">
            {registeredEmail}
          </div>

          {resendError && (
            <p className="text-sm text-red-600 dark:text-red-400">
              Não foi possível reenviar o e-mail. Tente novamente.
            </p>
          )}
          {resendSuccess && (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              E-mail de confirmação reenviado. Confira sua caixa de entrada.
            </p>
          )}

          <Button
            type="button"
            variant="outline"
            className="w-full"
            isLoading={isResending}
            onClick={handleResend}
          >
            Reenviar e-mail de confirmação
          </Button>
        </CardContent>
        <CardFooter className="flex justify-center border-t border-zinc-100 pt-5 pb-6 dark:border-zinc-900">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Já confirmou seu e-mail?{" "}
            <a
              href="/login"
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Fazer login
            </a>
          </p>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md backdrop-blur-md bg-white/90 border border-zinc-200/50 shadow-2xl shadow-zinc-200/30 dark:bg-zinc-950/85 dark:border-zinc-800/50 dark:shadow-black/50">
      <CardHeader className="space-y-2 text-center pb-4">
        <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Criar Conta
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          Preencha os dados para se cadastrar no condomínio
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
              <WarningCircle size={20} className="shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="relative">
            <Input
              label="Nome Completo"
              name="name"
              type="text"
              placeholder="Seu nome"
              required
              disabled={isLoading}
              value={formData.name}
              onChange={handleChange}
              className="pl-10"
            />
            <div className="absolute left-3.5 top-[38px] text-zinc-400 pointer-events-none">
              <User size={18} />
            </div>
          </div>

          <div className="relative">
            <Input
              label="E-mail"
              name="email"
              type="email"
              placeholder="exemplo@condominio.com"
              required
              disabled={isLoading}
              value={formData.email}
              onChange={handleChange}
              className="pl-10"
            />
            <div className="absolute left-3.5 top-[38px] text-zinc-400 pointer-events-none">
              <EnvelopeSimple size={18} />
            </div>
          </div>

          <div className="relative">
            <Input
              label="Senha"
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              required
              disabled={isLoading}
              value={formData.password}
              onChange={handleChange}
              className="pl-10 pr-10"
            />
            <div className="absolute left-3.5 top-[38px] text-zinc-400 pointer-events-none">
              <LockSimple size={18} />
            </div>
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-[38px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
            >
              {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
            </button>
            <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-1">
              Minimo de 6 caracteres
            </p>
          </div>

          <div className="relative">
            <Input
              label="Confirmar Senha"
              name="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              placeholder="••••••••"
              required
              disabled={isLoading}
              value={formData.confirmPassword}
              onChange={handleChange}
              error={confirmError ?? undefined}
              className="pl-10 pr-10"
            />
            <div className="absolute left-3.5 top-[38px] text-zinc-400 pointer-events-none">
              <LockSimple size={18} />
            </div>
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-3.5 top-[38px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
            >
              {showConfirmPassword ? (
                <EyeSlash size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>

          <CondominiumSearch
            onSelect={(condominium) =>
              setFormData((prev) => ({
                ...prev,
                condominiumId: condominium?.id,
              }))
            }
          />

          <Button type="submit" className="w-full mt-2" isLoading={isLoading}>
            Cadastrar
          </Button>
        </form>
      </CardContent>

      <CardFooter className="flex justify-center border-t border-zinc-100 pt-5 pb-6 dark:border-zinc-900">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Já tem conta?{" "}
          <a
            href="/login"
            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Fazer login
          </a>
        </p>
      </CardFooter>
    </Card>
  );
}