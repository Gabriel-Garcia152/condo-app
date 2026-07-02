"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ServiceArea } from "@condo-app/shared-types";
import type { ICreateRequestInput } from "@condo-app/shared-types";
import { useAuth } from "@/providers/auth-context";
import { createRequest } from "@/services/requests";
import { getCreateRequestErrorMessage } from "@/lib/error-handler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  WarningCircle,
  ArrowLeft,
  NotePencil,
} from "@phosphor-icons/react";

const AREA_OPTIONS = [
  { value: ServiceArea.HYDRAULIC, label: "Hidráulica" },
  { value: ServiceArea.ELECTRICAL, label: "Elétrica" },
  { value: ServiceArea.CONSTRUCTION, label: "Obra" },
];

export function RequestForm() {
  const { user } = useAuth();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState<ICreateRequestInput>({
    title: "",
    description: "",
    area: ServiceArea.HYDRAULIC,
    condominiumId: user?.condominiumId ?? "",
  });

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsLoading(true);

    try {
      await createRequest(formData);
      router.push("/dashboard/requests");
    } catch (err: unknown) {
      setFormError(getCreateRequestErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const inputId = "request-description";

  return (
    <div className="max-w-2xl mx-auto">
      <button
        onClick={() => router.push("/dashboard/requests")}
        className="flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200 mb-6 transition-colors cursor-pointer"
      >
        <ArrowLeft size={16} />
        Voltar para solicitações
      </button>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <NotePencil size={22} weight="duotone" />
            </div>
            <div>
              <CardTitle>Nova Solicitação</CardTitle>
              <CardDescription>
                Registre um novo problema de manutenção no condomínio
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            {formError && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
                <WarningCircle size={20} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <Input
              label="Título"
              name="title"
              type="text"
              placeholder="Ex: Vazamento na pia do banheiro"
              required
              disabled={isLoading}
              value={formData.title}
              onChange={handleChange}
            />

            <div className="flex flex-col gap-1.5 w-full">
              <label
                htmlFor={inputId}
                className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Descrição
              </label>
              <textarea
                id={inputId}
                name="description"
                placeholder="Descreva o problema em detalhes..."
                required
                disabled={isLoading}
                value={formData.description}
                onChange={handleChange}
                rows={4}
                className="flex w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 transition-all placeholder:text-zinc-400 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 resize-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-blue-500 dark:focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-col gap-1.5 w-full">
              <label
                htmlFor="request-area"
                className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Área
              </label>
              <select
                id="request-area"
                name="area"
                required
                disabled={isLoading}
                value={formData.area}
                onChange={handleChange}
                className="flex h-11 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 transition-all placeholder:text-zinc-400 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-blue-500 dark:focus:ring-blue-500"
              >
                {AREA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push("/dashboard/requests")}
                className="w-full sm:w-auto order-2 sm:order-1"
              >
                Cancelar
              </Button>
              <Button type="submit" isLoading={isLoading} className="w-full sm:w-auto order-1 sm:order-2">
                Criar Solicitação
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
