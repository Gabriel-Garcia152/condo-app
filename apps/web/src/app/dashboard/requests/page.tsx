"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import type { IRequest } from "@condo-app/shared-types";
import { ServiceArea } from "@condo-app/shared-types";
import { listRequests } from "@/services/requests";
import { useAuth } from "@/providers/auth-context";
import { getCondominium } from "@/services/condominium";
import { Button } from "@/components/ui/button";
import { RequestCard } from "@/components/requests/request-card";
import {
  Plus,
  Funnel,
  WarningCircle,
  List,
  ArrowLeft,
} from "@phosphor-icons/react";

const AREA_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Todas" },
  { value: ServiceArea.HYDRAULIC, label: "Hidráulica" },
  { value: ServiceArea.ELECTRICAL, label: "Elétrica" },
  { value: ServiceArea.CONSTRUCTION, label: "Obra" },
];

export default function RequestsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<IRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [areaFilter, setAreaFilter] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [condominiumName, setCondominiumName] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params: { area?: string; mine?: boolean } = {};
      if (areaFilter) params.area = areaFilter;
      if (mineOnly) params.mine = true;
      const data = await listRequests(
        Object.keys(params).length > 0 ? params : undefined
      );
      setRequests(data);
    } catch {
      setError("Erro ao carregar solicitações. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, [areaFilter, mineOnly]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    if (!user?.condominiumId || condominiumName) return;

    getCondominium(user.condominiumId)
      .then((c) => setCondominiumName(c.name))
      .catch(() => {});
  }, [user?.condominiumId, condominiumName]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className="flex items-center gap-2 mb-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            <ArrowLeft size={16} />
            Dashboard
          </Link>
        </div>

        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 shrink-0">
              <List size={22} weight="duotone" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold truncate">Solicitações</h1>
              <p className="text-sm text-zinc-500 truncate">
                {condominiumName ?? "Solicitações do condomínio"}
              </p>
            </div>
          </div>
          <Link href="/dashboard/requests/new" className="shrink-0">
            <Button className="sm:w-auto">
              <Plus size={16} weight="bold" />
              <span className="hidden sm:inline">Nova Solicitação</span>
            </Button>
          </Link>
        </div>

        <div className="mt-6 sm:mt-8 mb-4 sm:mb-6 -mx-4 sm:mx-0">
          <div className="flex items-center gap-2 px-4 sm:px-0 overflow-x-auto flex-nowrap [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <Funnel size={16} className="text-zinc-500 shrink-0" />
            {AREA_FILTERS.map((filter) => (
              <button
                key={filter.value}
                onClick={() => setAreaFilter(filter.value)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  areaFilter === filter.value
                    ? "bg-zinc-800 text-zinc-100"
                    : "bg-zinc-900 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
                }`}
              >
                {filter.label}
              </button>
            ))}

            <span className="shrink-0 w-px h-4 bg-zinc-800" />

            <button
              onClick={() => setMineOnly((prev) => !prev)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mineOnly
                  ? "bg-blue-600 text-white"
                  : "bg-zinc-900 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
              }`}
            >
              Minhas solicitações
            </button>
          </div>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center py-20">
            <div className="flex items-center gap-3 text-zinc-500">
              <svg
                className="animate-spin h-5 w-5"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span className="text-sm">Carregando...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
            <WarningCircle size={20} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!isLoading && !error && requests.length === 0 && (
          <div className="text-center py-20">
            <div className="flex justify-center mb-4 text-zinc-600">
              <List size={40} weight="thin" />
            </div>
            <p className="text-zinc-500 text-sm mb-1">
              {areaFilter
                ? "Nenhuma solicitação encontrada com esse filtro."
                : "Nenhuma solicitação encontrada."}
            </p>
            {!areaFilter && (
              <Link href="/dashboard/requests/new">
                <Button variant="outline" className="mt-4" size="sm">
                  <Plus size={16} />
                  Criar primeira solicitação
                </Button>
              </Link>
            )}
          </div>
        )}

        {!isLoading && !error && requests.length > 0 && (
          <div className="flex flex-col gap-3">
            {requests.map((request) => (
              <RequestCard key={request.id} request={request} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
