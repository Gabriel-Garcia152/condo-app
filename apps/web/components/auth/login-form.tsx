"use client";

import { useState } from "react";
import {
  EnvelopeSimple,
  LockSimple,
  Eye,
  EyeSlash,
  WarningCircle,
  Key,
} from "@phosphor-icons/react";
import type { ILoginInput } from "@condo-app/shared-types";
import { useAuth } from "@/providers/auth-context";
import { getLoginErrorMessage } from "@/lib/error-handler";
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
import { useRouter } from "next/navigation";

export function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const [formData, setFormData] = useState<ILoginInput>({
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsLoading(true);

    try {
      await login(formData);
      router.push("/dashboard");
    } catch (err: unknown) {
      setFormError(getLoginErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md backdrop-blur-md bg-white/90 border border-zinc-200/50 shadow-2xl shadow-zinc-200/30 dark:bg-zinc-950/85 dark:border-zinc-800/50 dark:shadow-black/50">
      <CardHeader className="space-y-2 text-center pb-4">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 mb-2">
          <Key size={26} weight="duotone" />
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Acesso ao Sistema
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          Digite seu e-mail e senha para gerenciar solicitações do condomínio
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
          </div>

              <div className="text-right">
                <a
                  href="/forgot-password"
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Esqueceu a senha?
                </a>
              </div>

          <Button type="submit" className="w-full mt-2" isLoading={isLoading}>
            Entrar no Painel
          </Button>
        </form>
      </CardContent>

      <CardFooter className="flex justify-center border-t border-zinc-100 pt-5 pb-6 dark:border-zinc-900">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Ainda não tem cadastro?{" "}
          <a
            href="/register"
            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Criar conta
          </a>
        </p>
      </CardFooter>
    </Card>
  );
}
