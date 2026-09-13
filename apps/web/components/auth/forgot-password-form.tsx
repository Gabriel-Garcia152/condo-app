"use client";

import { useState } from "react";
import { EnvelopeSimple, WarningCircle, CheckCircle } from "@phosphor-icons/react";
import type { IForgotPasswordInput } from "@condo-app/shared-types";
import { forgotPasswordService } from "@/services/auth";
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

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsLoading(true);

    try {
      const payload: IForgotPasswordInput = { email };
      await forgotPasswordService(payload);
      setSent(true);
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, { 400: "Não foi possível enviar o link de recuperação. Tente novamente." }));
    } finally {
      setIsLoading(false);
    }
  };

  if (sent) {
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
            Enviamos um link de recuperação para <strong>{email}</strong>. Siga
            as instruções para redefinir sua senha.
          </CardDescription>
        </CardHeader>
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

  return (
    <Card className="w-full max-w-md backdrop-blur-md bg-white/90 border border-zinc-200/50 shadow-2xl shadow-zinc-200/30 dark:bg-zinc-950/85 dark:border-zinc-800/50 dark:shadow-black/50">
      <CardHeader className="space-y-2 text-center pb-4">
        <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Esqueceu a senha?
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          Informe seu e-mail e enviaremos um link para redefinir a senha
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
              label="E-mail de Acesso"
              name="email"
              type="email"
              placeholder="exemplo@condominio.com"
              required
              disabled={isLoading}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10"
            />
            <div className="absolute left-3.5 top-[38px] text-zinc-400 pointer-events-none">
              <EnvelopeSimple size={18} />
            </div>
          </div>

          <Button type="submit" className="w-full mt-2" isLoading={isLoading}>
            Enviar link de recuperação
          </Button>
        </form>
      </CardContent>

      <CardFooter className="flex justify-center border-t border-zinc-100 pt-5 pb-6 dark:border-zinc-900">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Lembrou a senha?{" "}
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