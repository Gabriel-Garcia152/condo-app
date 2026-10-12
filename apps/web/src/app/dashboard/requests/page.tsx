"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import type { IRequest } from "@condo-app/shared-types";
import { RequestStatus, GlobalRole } from "@condo-app/shared-types";
import { listRequests } from "@/services/requests";
import { AREA_OPTIONS } from "@/lib/service-area";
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
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Plus,
  WarningCircle,
  MagnifyingGlass,
  ClipboardText,
  Funnel,
} from "@phosphor-icons/react";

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
  ...AREA_OPTIONS,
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [hideBar, setHideBar] = useState(false);
  const [workerTab, setWorkerTab] = useState<"queue" | "executions">("queue");

  const isWorker = user?.role === GlobalRole.WORKER;

  useEffect(() => {
    let lastScrollY = window.scrollY;
    const onScroll = () => {
      const currentY = window.scrollY;
      if (currentY < 16) {
        setHideBar(false);
      } else if (currentY > lastScrollY + 8) {
        setHideBar(true);
      } else if (currentY < lastScrollY - 8) {
        setHideBar(false);
      }
      lastScrollY = currentY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const fetchRequests = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params: { area?: string; status?: string; mine?: boolean } = {};
      if (areaFilter !== ALL) params.area = areaFilter;
      if (statusFilter !== ALL) params.status = statusFilter;
      if (authorFilter === "mine" && !isWorker) params.mine = true;
      const data = await listRequests(
        Object.keys(params).length > 0 ? params : undefined
      );
      setRequests(data);
    } catch {
      setError("Erro ao carregar solicitações. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, [areaFilter, statusFilter, authorFilter, isWorker]);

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
    // Fila do prestador (WORKER_FLOW): aba "Fila de cotação" são as da própria
    // área em cotação; aba "Minhas execuções" são as atribuídas a ele.
    const scoped = isWorker
      ? requests.filter((request) =>
          workerTab === "queue"
            ? request.status === RequestStatus.PENDING ||
              request.status === RequestStatus.BUDGETING
            : request.assignedWorkerId != null &&
              request.assignedWorkerId === user?.id
        )
      : requests;
    const term = search.trim().toLowerCase();
    if (!term) return scoped;
    return scoped.filter((request) => {
      const haystack = `${request.title} ${request.description} ${request.requesterName}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [requests, search, isWorker, workerTab, user?.id]);

  const hasActiveFilters =
    areaFilter !== ALL || statusFilter !== ALL || authorFilter !== ALL;

  const activeFilterCount = [areaFilter, statusFilter, authorFilter].filter(
    (f) => f !== ALL
  ).length;

  const clearFilters = () => {
    setAreaFilter(ALL);
    setStatusFilter(ALL);
    setAuthorFilter(ALL);
  };

  const filterSelects = (
    <>
      {!isWorker && (
        <FilterSelect
          value={areaFilter}
          onValueChange={setAreaFilter}
          options={AREA_FILTERS}
          ariaLabel="Filtrar por categoria"
        />
      )}
      <FilterSelect
        value={statusFilter}
        onValueChange={setStatusFilter}
        options={STATUS_FILTERS}
        ariaLabel="Filtrar por status"
      />
      {!isWorker && (
        <FilterSelect
          value={authorFilter}
          onValueChange={setAuthorFilter}
          options={AUTHOR_FILTERS}
          ariaLabel="Filtrar por autor"
        />
      )}
    </>
  );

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
              {isWorker
                ? "Fila de cotação e execuções"
                : condominiumName ?? "Solicitações do condomínio"}
            </p>
          </div>
        </div>
        {!isWorker && (
          <Link href="/dashboard/requests/new" className="shrink-0">
            <Button className="sm:w-auto">
              <Plus size={16} weight="bold" />
              <span className="hidden sm:inline">Nova Solicitação</span>
            </Button>
          </Link>
        )}
      </div>

      {isWorker && (
        <div className="mb-4 flex gap-2">
          <Button
            variant={workerTab === "queue" ? "primary" : "outline"}
            size="sm"
            onClick={() => setWorkerTab("queue")}
          >
            Fila de cotação
          </Button>
          <Button
            variant={workerTab === "executions" ? "primary" : "outline"}
            size="sm"
            onClick={() => setWorkerTab("executions")}
          >
            Minhas execuções
          </Button>
        </div>
      )}

      <div
        className={`sticky top-14 z-20 -mx-4 -mt-2 mb-6 border-b border-border bg-background/80 px-4 py-3 backdrop-blur transition-transform duration-300 sm:-mx-8 sm:px-8 ${
          hideBar ? "-translate-y-full" : "translate-y-0"
        }`}
      >
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-52">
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

          <Button
            variant="outline"
            size="sm"
            className="shrink-0 md:hidden"
            onClick={() => setFiltersOpen(true)}
          >
            <Funnel size={15} />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span className="flex size-5 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </Button>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="hidden shrink-0 md:inline-flex"
              onClick={clearFilters}
            >
              Limpar filtros
            </Button>
          )}
        </div>

        <div
          className={`mt-3 hidden gap-3 md:grid ${
            isWorker ? "md:grid-cols-1 md:max-w-xs" : "md:grid-cols-3"
          }`}
        >
          {filterSelects}
        </div>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Filtros</SheetTitle>
            <SheetDescription>
              Ajuste os filtros das solicitações.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 p-4">
            {filterSelects}
            <div className="flex gap-2 pt-1">
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex-1"
                  onClick={clearFilters}
                >
                  Limpar filtros
                </Button>
              )}
              <SheetClose asChild>
                <Button size="sm" className="flex-1">
                  Ver solicitações
                </Button>
              </SheetClose>
            </div>
          </div>
        </SheetContent>
      </Sheet>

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
            {isWorker
              ? workerTab === "queue"
                ? "Nenhuma solicitação aguardando orçamento na sua área."
                : "Você ainda não tem execuções atribuídas."
              : hasActiveFilters || search
                ? "Nenhuma solicitação encontrada com esses filtros."
                : "Nenhuma solicitação encontrada."}
          </p>
          {!hasActiveFilters && !search && !isWorker && (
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

function FilterSelect({
  value,
  onValueChange,
  options,
  ariaLabel,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  ariaLabel: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}