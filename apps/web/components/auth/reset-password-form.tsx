"use client";

import { useState } from "react";
import {
  LockSimple,
  WarningCircle,
  CheckCircle,
  Eye,
  EyeSlash,
} from "@phosphor-icons/react";
import type { IResetPasswordInput } from "@condo-app/shared-types";
import { resetPasswordService } from "@/services/auth";
import { getErrorMessage } from "@/lib/error-handler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

interface Props {
  token: string;
  email: string;
}

export function ResetPasswordForm({ token, email }: Props) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setConfirmError(null);

    if (!PASSWORD_REGEX.test(password)) {
      setFormError(
        "A senha deve ter no mínimo 8 caracteres, com 1 maiúscula, 1 minúscula e 1 dígito"
      );
      return;
    }

    if (password !== confirmPassword) {
      setConfirmError("As senhas não coincidem.");
      return;
    }

    setIsLoading(true);

    try {
      const payload: IResetPasswordInput = { email, token, password };
      await resetPasswordService(payload);
      setSuccess(true);
    } catch (err: unknown) {
      setFormError(
        getErrorMessage(err, {
          401: "Código inválido ou expirado. Solicite um novo link de recuperação.",
          400: "Não foi possível atualizar a senha. Tente novamente.",
        })
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <Card className="w-full max-w-md backdrop-blur-md bg-white/90 border border-zinc-200/50 shadow-2xl shadow-zinc-200/30 dark:bg-zinc-950/85 dark:border-zinc-800/50 dark:shadow-black/50">
        <CardHeader className="space-y-3 text-center pb-4">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
            <CheckCircle size={26} weight="duotone" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Senha redefinida!
          </CardTitle>
          <CardDescription className="text-zinc-500 dark:text-zinc-400">
            Sua senha foi atualizada com sucesso. Faça login para continuar.
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex justify-center border-t border-zinc-100 pt-5 pb-6 dark:border-zinc-900">
          <a
            href="/login"
            className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Ir para o login
          </a>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md backdrop-blur-md bg-white/90 border border-zinc-200/50 shadow-2xl shadow-zinc-200/30 dark:bg-zinc-950/85 dark:border-zinc-800/50 dark:shadow-black/50">
      <CardHeader className="space-y-2 text-center pb-4">
        <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Redefinir Senha
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          Crie uma nova senha para a conta <strong>{email}</strong>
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
              label="Nova senha"
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              required
              disabled={isLoading}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
          </div>

          <div className="relative">
            <Input
              label="Confirmar senha"
              name="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              placeholder="••••••••"
              required
              disabled={isLoading}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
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

          <Button type="submit" className="w-full mt-2" isLoading={isLoading}>
            Redefinir senha
          </Button>
        </form>
      </CardContent>

      <CardFooter className="flex justify-center border-t border-zinc-100 pt-5 pb-6 dark:border-zinc-900">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          <a
            href="/login"
            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Voltar para o login
          </a>
        </p>
      </CardFooter>
    </Card>
  );
}