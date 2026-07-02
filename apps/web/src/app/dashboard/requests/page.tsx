"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import type { IRequest } from "@condo-app/shared-types";
import { RequestStatus } from "@condo-app/shared-types";
import { listRequests } from "@/services/requests";
import { useAuth } from "@/providers/auth-context";
import { Button } from "@/components/ui/button";
import { RequestCard } from "@/components/requests/request-card";
import {
  Plus,
  Funnel,
  WarningCircle,
  List,
} from "@phosphor-icons/react";

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Todas" },
  { value: RequestStatus.OPEN, label: "Aberto" },
  { value: RequestStatus.PENDING, label: "Pendente" },
  { value: RequestStatus.BUDGETING, label: "Orçando" },
  { value: RequestStatus.APPROVED, label: "Aprovada" },
  { value: RequestStatus.IN_PROGRESS, label: "Em Execução" },
  { value: RequestStatus.VALIDATING, label: "Validando" },
  { value: RequestStatus.COMPLETED, label: "Concluída" },
  { value: RequestStatus.CANCELED, label: "Cancelada" },
];

export default function RequestsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<IRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");

  const fetchRequests = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = statusFilter ? { status: statusFilter } : undefined;
      const data = await listRequests(params);
      setRequests(data);
    } catch {
      setError("Erro ao carregar solicitações. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchRequests();
  }, [fetchRequests]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="max-w-4xl mx-auto p-8">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <List size={22} weight="duotone" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Solicitações</h1>
              <p className="text-sm text-zinc-500">
                {user?.role === "RESIDENT"
                  ? "Minhas solicitações"
                  : "Solicitações do condomínio"}
              </p>
            </div>
          </div>
          <Link href="/dashboard/requests/new">
            <Button>
              <Plus size={16} weight="bold" />
              Nova Solicitação
            </Button>
          </Link>
        </div>

        <div className="flex items-center gap-2 mt-8 mb-6">
          <Funnel size={16} className="text-zinc-500" />
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              onClick={() => setStatusFilter(filter.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === filter.value
                  ? "bg-zinc-800 text-zinc-100"
                  : "bg-zinc-900 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
              }`}
            >
              {filter.label}
            </button>
          ))}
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
              {statusFilter
                ? "Nenhuma solicitação encontrada com esse filtro."
                : "Nenhuma solicitação encontrada."}
            </p>
            {!statusFilter && (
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
          <div className="space-y-3">
            {requests.map((request) => (
              <RequestCard key={request.id} request={request} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
