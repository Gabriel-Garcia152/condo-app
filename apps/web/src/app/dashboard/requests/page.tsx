"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import type { IRequest } from "@condo-app/shared-types";
import { RequestStatus, ServiceArea } from "@condo-app/shared-types";
import { listRequests } from "@/services/requests";
import { useAuth } from "@/providers/auth-context";
import { getCondominium } from "@/services/condominium";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RequestCard } from "@/components/requests/request-card";
import { Plus, WarningCircle, MagnifyingGlass, ClipboardText } from "@phosphor-icons/react";

const ALL = "__all";

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: ALL, label: "Todos os status" },
  { value: RequestStatus.OPEN, label: "Aberto" },
  { value: RequestStatus.PENDING, label: "Pendente" },
  { value: RequestStatus.BUDGETING, label: "Orçando" },
  { value: RequestStatus.APPROVED, label: "Aprovada" },
  { value: RequestStatus.IN_PROGRESS, label: "Em Execução" },
  { value: RequestStatus.VALIDATING, label: "Validando" },
  { value: RequestStatus.ADJUSTING, label: "Ajustando" },
  { value: RequestStatus.COMPLETED, label: "Concluída" },
  { value: RequestStatus.CANCELED, label: "Cancelada" },
];

const AREA_FILTERS: { value: string; label: string }[] = [
  { value: ALL, label: "Todas as áreas" },
  { value: ServiceArea.HYDRAULIC, label: "Hidráulica" },
  { value: ServiceArea.ELECTRICAL, label: "Elétrica" },
  { value: ServiceArea.CONSTRUCTION, label: "Obra" },
];

const AUTHOR_FILTERS: { value: string; label: string }[] = [
  { value: ALL, label: "Todas as solicitações" },
  { value: "mine", label: "Apenas as minhas" },
];

export default function RequestsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<IRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [areaFilter, setAreaFilter] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [authorFilter, setAuthorFilter] = useState(ALL);
  const [search, setSearch] = useState("");
  const [condominiumName, setCondominiumName] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params: { area?: string; status?: string; mine?: boolean } = {};
      if (areaFilter !== ALL) params.area = areaFilter;
      if (statusFilter !== ALL) params.status = statusFilter;
      if (authorFilter === "mine") params.mine = true;
      const data = await listRequests(
        Object.keys(params).length > 0 ? params : undefined
      );
      setRequests(data);
    } catch {
      setError("Erro ao carregar solicitações. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, [areaFilter, statusFilter, authorFilter]);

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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return requests;
    return requests.filter((request) => {
      const haystack = `${request.title} ${request.description} ${request.requesterName}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [requests, search]);

  const hasActiveFilters =
    areaFilter !== ALL || statusFilter !== ALL || authorFilter !== ALL;

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-6">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 shrink-0">
            <ClipboardText size={22} weight="duotone" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold truncate">
              Solicitações
            </h1>
            <p className="text-sm text-muted-foreground truncate">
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

      <div className="sticky top-14 z-20 -mx-4 -mt-2 mb-6 border-b border-border bg-background/80 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 basis-52">
            <MagnifyingGlass
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, descrição ou autor..."
              className="pl-9"
            />
          </div>

          <Select value={areaFilter} onValueChange={setAreaFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AREA_FILTERS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={authorFilter} onValueChange={setAuthorFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUTHOR_FILTERS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setAreaFilter(ALL);
                setStatusFilter(ALL);
                setAuthorFilter(ALL);
              }}
            >
              Limpar filtros
            </Button>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <div className="flex items-center gap-3 text-muted-foreground">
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

      {!isLoading && !error && filtered.length === 0 && (
        <div className="text-center py-20">
          <div className="flex justify-center mb-4 text-muted-foreground">
            <ClipboardText size={40} weight="thin" />
          </div>
          <p className="text-muted-foreground text-sm mb-1">
            {hasActiveFilters || search
              ? "Nenhuma solicitação encontrada com esses filtros."
              : "Nenhuma solicitação encontrada."}
          </p>
          {!hasActiveFilters && !search && (
            <Link href="/dashboard/requests/new">
              <Button variant="outline" className="mt-4" size="sm">
                <Plus size={16} />
                Criar primeira solicitação
              </Button>
            </Link>
          )}
        </div>
      )}

      {!isLoading && !error && filtered.length > 0 && (
        <div className="flex flex-col gap-3">
          {filtered.map((request) => (
            <RequestCard key={request.id} request={request} />
          ))}
        </div>
      )}
    </div>
  );
}