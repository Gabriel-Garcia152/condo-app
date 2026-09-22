"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { WarningCircle, CheckCircle, SpinnerGap } from "@phosphor-icons/react";
import { useAuth } from "@/providers/auth-context";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Status = "loading" | "success" | "error";

export function CallbackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { verifyEmail } = useAuth();

  const token = searchParams.get("token");
  const email = searchParams.get("email");

  const [status, setStatus] = useState<Status>(
    token && email ? "loading" : "error"
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    token && email ? null : "Link de confirmação inválido ou incompleto."
  );

  useEffect(() => {
    if (!token || !email) return;

    let redirectTimer: ReturnType<typeof setTimeout> | undefined;

    verifyEmail({ email, token })
      .then(() => {
        setStatus("success");
        redirectTimer = setTimeout(() => router.push("/dashboard"), 1200);
      })
      .catch(() => {
        setStatus("error");
        setErrorMessage(
          "Código inválido ou expirado. Solicite um novo link de confirmação."
        );
      });

    return () => {
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [token, email, verifyEmail, setStatus, setErrorMessage, router]);

  return (
    <Card className="w-full max-w-md backdrop-blur-md bg-white/90 border border-zinc-200/50 shadow-2xl shadow-zinc-200/30 dark:bg-zinc-950/85 dark:border-zinc-800/50 dark:shadow-black/50">
      <CardHeader className="space-y-3 text-center pb-4">
        {status === "loading" && (
          <>
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <SpinnerGap size={26} weight="duotone" className="animate-spin" />
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Confirmando seu e-mail...
            </CardTitle>
            <CardDescription className="text-zinc-500 dark:text-zinc-400">
              Aguarde um momento enquanto validamos o código.
            </CardDescription>
          </>
        )}

        {status === "success" && (
          <>
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <CheckCircle size={26} weight="duotone" />
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              E-mail confirmado!
            </CardTitle>
            <CardDescription className="text-zinc-500 dark:text-zinc-400">
              Sua conta foi ativada com sucesso.
            </CardDescription>
          </>
        )}

        {status === "error" && (
          <>
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <WarningCircle size={26} weight="duotone" />
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Falha na confirmação
            </CardTitle>
            <CardDescription className="text-zinc-500 dark:text-zinc-400">
              {errorMessage}
            </CardDescription>
          </>
        )}
      </CardHeader>

      {status === "success" && (
        <CardContent className="text-center pb-2">
          <a
            href="/dashboard"
            className="inline-block rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            Ir para o Painel
          </a>
        </CardContent>
      )}

      <CardFooter className="flex justify-center border-t border-zinc-100 pt-5 pb-6 dark:border-zinc-900">
        {status === "error" ? (
          <a
            href="/login"
            className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Voltar para o login
          </a>
        ) : status === "loading" ? null : (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            <a
              href="/login"
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Fazer login
            </a>
          </p>
        )}
      </CardFooter>
    </Card>
  );
}