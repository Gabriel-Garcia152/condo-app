"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Buildings,
  Check,
  Lock,
  MagnifyingGlass,
  ShieldSlash,
  Star,
  Users,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  CondominiumRole,
  GlobalRole,
} from "@condo-app/shared-types";
import type {
  ICondominiumRestriction,
  ICompanySummary,
  IWorkerSummary,
  IRestrictionTargets,
} from "@condo-app/shared-types";
import {
  createRestriction,
  deleteRestriction,
  listRestrictions,
  listRestrictionTargets,
} from "@/services/restrictions";
import { getErrorMessage } from "@/lib/error-handler";
import { getAreaLabel } from "@/lib/service-area";
import { getCondominium } from "@/services/condominium";
import { useAuth } from "@/providers/auth-context";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  RestrictionDialogs,
  type BlockTargetState,
} from "@/components/bloqueios/restriction-dialogs";

const TABS: { value: "active" | "workers" | "companies"; label: string }[] = [
  { value: "active", label: "Bloqueios ativos" },
  { value: "workers", label: "Prestadores" },
  { value: "companies", label: "Empresas" },
];

const BLOCK_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique o alvo do bloqueio.",
  403: "Você não tem permissão para esta ação.",
  404: "Prestador, empresa ou bloqueio não encontrado.",
  409: "Já existe um bloqueio ativo para este alvo.",
};

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

export default function BloqueiosPage() {
  const { user } = useAuth();
  const [targets, setTargets] = useState<IRestrictionTargets | null>(null);
  const [restrictions, setRestrictions] = useState<
    ICondominiumRestriction[] | null
  >(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"active" | "workers" | "companies">("active");
  const [search, setSearch] = useState("");
  const [blockTarget, setBlockTarget] = useState<BlockTargetState | null>(null);
  const [blockReason, setBlockReason] = useState("");
  const [confirmUnblock, setConfirmUnblock] =
    useState<ICondominiumRestriction | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [condominiumName, setCondominiumName] = useState<string | null>(null);

  const canManage =
    user?.role === CondominiumRole.SYNDIC ||
    user?.role === GlobalRole.PLATFORM_ADMIN;

  const fetchData = useCallback(async () => {
    if (!user?.condominiumId) return;
    setIsLoading(true);
    setError(null);
    try {
      const [restrictionsData, targetsData] = await Promise.all([
        listRestrictions(user.condominiumId),
        listRestrictionTargets(user.condominiumId),
      ]);
      setRestrictions(restrictionsData);
      setTargets(targetsData);
    } catch {
      setError("Erro ao carregar bloqueios. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!user?.condominiumId || condominiumName) return;

    getCondominium(user.condominiumId)
      .then((c) => setCondominiumName(c.name))
      .catch(() => {});
  }, [user?.condominiumId, condominiumName]);

  const blockedWorkerIds = new Set(
    (restrictions ?? []).map((r) => r.workerId).filter(Boolean)
  );
  const blockedCompanyIds = new Set(
    (restrictions ?? []).map((r) => r.companyId).filter(Boolean)
  );

  // Restrição ativa por alvo, para desbloquear direto nas abas de listagem.
  const workerRestrictions = new Map<string, ICondominiumRestriction>();
  const companyRestrictions = new Map<string, ICondominiumRestriction>();
  for (const restriction of restrictions ?? []) {
    if (restriction.workerId) {
      workerRestrictions.set(restriction.workerId, restriction);
    }
    if (restriction.companyId) {
      companyRestrictions.set(restriction.companyId, restriction);
    }
  }

  const startBlockWorker = (worker: IWorkerSummary) => {
    setActionError(null);
    setBlockTarget({
      title: "Bloquear prestador?",
      description: `${worker.name} deixará de ver e cotar solicitações neste condomínio (o vínculo com a empresa não é afetado).`,
      payload: { workerId: worker.id },
    });
  };

  const startBlockCompany = (company: ICompanySummary) => {
    setActionError(null);
    setBlockTarget({
      title: "Bloquear empresa?",
      description: `Todos os prestadores de ${company.name} deixarão de ver e cotar solicitações neste condomínio.`,
      payload: { companyId: company.id },
    });
  };

  const handleBlock = async () => {
    if (!blockTarget || !user?.condominiumId) return;
    setBusyId("block");
    setActionError(null);
    try {
      await createRestriction(user.condominiumId, {
        ...blockTarget.payload,
        reason: blockReason.trim() || undefined,
      });
      setBlockTarget(null);
      setBlockReason("");
      setNotice("Bloqueio aplicado a este condomínio.");
      await fetchData();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, BLOCK_MESSAGES));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async () => {
    if (!confirmUnblock || !user?.condominiumId) return;
    setBusyId(confirmUnblock.id);
    setActionError(null);
    try {
      await deleteRestriction(user.condominiumId, confirmUnblock.id);
      setConfirmUnblock(null);
      setNotice("Bloqueio removido.");
      await fetchData();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, BLOCK_MESSAGES));
      setConfirmUnblock(null);
    } finally {
      setBusyId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredWorkers = (targets?.workers ?? []).filter((worker) =>
    !q
      ? true
      : worker.name.toLowerCase().includes(q) ||
        (worker.companyName ?? "").toLowerCase().includes(q)
  );
  const filteredCompanies = (targets?.companies ?? []).filter((company) =>
    !q ? true : company.name.toLowerCase().includes(q)
  );
  const workerCountByCompany = new Map<string, number>();
  for (const worker of targets?.workers ?? []) {
    if (worker.companyId) {
      workerCountByCompany.set(
        worker.companyId,
        (workerCountByCompany.get(worker.companyId) ?? 0) + 1
      );
    }
  }

  if (!user || user.condominiumId === null) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">
          Você ainda não pertence a um condomínio.
        </p>
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="text-center py-20">
        <div className="flex justify-center mb-4 text-muted-foreground">
          <ShieldSlash size={40} weight="thin" />
        </div>
        <p className="text-muted-foreground text-sm">
          Apenas síndicos e administradores podem gerenciar bloqueios.
        </p>
        <Link
          href="/dashboard"
          className="inline-block mt-4 text-sm text-blue-600 hover:underline dark:text-blue-400"
        >
          Voltar ao painel
        </Link>
      </div>
    );
  }

  const showSearch = tab === "workers" || tab === "companies";

  return (
    <div>
      <div className="flex items-center gap-3 min-w-0 mb-6">
        <div className="flex size-10 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400 shrink-0">
          <ShieldSlash size={22} weight="duotone" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold truncate">Bloqueios</h1>
          <p className="text-sm text-muted-foreground truncate">
            {condominiumName ??
              "Prestadores e empresas impedidos de cotar neste condomínio"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto flex-nowrap [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] mb-6">
        {TABS.map((item) => (
          <button
            key={item.value}
            onClick={() => setTab(item.value)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === item.value
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {showSearch && (
        <div className="relative mb-6 max-w-sm">
          <MagnifyingGlass
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === "workers"
                ? "Buscar prestador ou empresa..."
                : "Buscar empresa..."
            }
            className="flex h-11 w-full rounded-lg border border-zinc-200 bg-white py-2 pl-9 pr-3.5 text-sm text-zinc-900 transition-all placeholder:text-zinc-400 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-blue-500 dark:focus:ring-blue-500"
          />
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-green-100 bg-green-50 p-3 text-sm text-green-800 dark:border-green-900/30 dark:bg-green-950/30 dark:text-green-400 mb-4">
          <Check size={18} className="shrink-0" weight="bold" />
          <span>{notice}</span>
        </div>
      )}

      {(actionError || error) && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400 mb-4">
          <WarningCircle size={20} className="shrink-0" />
          <span>{actionError ?? error}</span>
        </div>
      )}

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

      {!isLoading && !error && tab === "active" && (
        <div className="space-y-3">
          {restrictions !== null && restrictions.length === 0 ? (
            <div className="text-center py-20">
              <div className="flex justify-center mb-4 text-muted-foreground">
                <ShieldSlash size={40} weight="thin" />
              </div>
              <p className="text-muted-foreground text-sm">
                Nenhum bloqueio ativo neste condomínio.
              </p>
            </div>
          ) : (
            (restrictions ?? []).map((restriction) => (
              <div
                key={restriction.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {restriction.workerId ? (
                      <ShieldSlash size={16} className="shrink-0" />
                    ) : (
                      <Buildings size={16} className="shrink-0" />
                    )}
                    <span className="truncate">
                      {restriction.workerName ??
                        restriction.companyName ??
                        "Bloqueio"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {restriction.reason ?? "Sem motivo informado."}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Desde {formatDate(restriction.createdAt)}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={busyId === restriction.id}
                  onClick={() => setConfirmUnblock(restriction)}
                >
                  Remover
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {!isLoading && !error && tab === "workers" && (
        <>
          {filteredWorkers.length === 0 ? (
            <div className="text-center py-20">
              <div className="flex justify-center mb-4 text-muted-foreground">
                <Users size={40} weight="thin" />
              </div>
              <p className="text-muted-foreground text-sm">
                {targets?.workers.length === 0
                  ? "Nenhum prestador cotou solicitações neste condomínio ainda. Prestadores aparecem aqui depois de enviarem um orçamento."
                  : "Nenhum prestador encontrado com essa busca."}
              </p>
            </div>
          ) : (
            <>
              <div className="hidden rounded-xl border border-border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Prestador</TableHead>
                      <TableHead>Área</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Avaliação</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredWorkers.map((worker) => (
                      <TableRow key={worker.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar>
                              <AvatarFallback>
                                {initials(worker.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {worker.name}
                              </p>
                              {worker.phone && (
                                <p className="truncate text-xs text-muted-foreground">
                                  {worker.phone}
                                </p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {worker.trade ? getAreaLabel(worker.trade) : "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {worker.companyName ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {worker.ratingCount > 0 &&
                          worker.ratingAvg != null ? (
                            <span className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Star
                                size={14}
                                weight="fill"
                                className="text-amber-500"
                              />
                              {worker.ratingAvg.toFixed(1)} ({worker.ratingCount})
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              Sem avaliações
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {blockedWorkerIds.has(worker.id) ? (
                            <Badge className="bg-red-500/15 text-red-500">
                              Bloqueado
                            </Badge>
                          ) : worker.companyId &&
                            blockedCompanyIds.has(worker.companyId) ? (
                            <Badge className="bg-red-500/15 text-red-500">
                              Bloqueado (empresa)
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-500/15 text-emerald-500">
                              Ativo
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end">
                            {blockedWorkerIds.has(worker.id) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                                onClick={() =>
                                  setConfirmUnblock(
                                    workerRestrictions.get(worker.id)!
                                  )
                                }
                              >
                                <ShieldSlash size={14} />
                                Desbloquear
                              </Button>
                            ) : worker.companyId &&
                              blockedCompanyIds.has(worker.companyId) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled
                                title="Desbloqueie a empresa na aba Empresas"
                              >
                                <Lock size={14} />
                                Empresa bloqueada
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                                onClick={() => startBlockWorker(worker)}
                              >
                                <ShieldSlash size={14} />
                                Bloquear
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-3 md:hidden">
                {filteredWorkers.map((worker) => (
                  <div
                    key={worker.id}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarFallback>{initials(worker.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {worker.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {worker.trade ? getAreaLabel(worker.trade) : "—"}
                          {worker.companyName
                            ? ` • ${worker.companyName}`
                            : ""}
                        </p>
                      </div>
                      {blockedWorkerIds.has(worker.id) ? (
                        <Badge className="bg-red-500/15 text-red-500">
                          Bloqueado
                        </Badge>
                      ) : worker.companyId &&
                        blockedCompanyIds.has(worker.companyId) ? (
                        <Badge className="bg-red-500/15 text-red-500">
                          Bloqueado (empresa)
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                      <p className="text-xs text-muted-foreground">
                        {worker.ratingCount > 0 && worker.ratingAvg != null
                          ? `★ ${worker.ratingAvg.toFixed(1)} (${worker.ratingCount})`
                          : "Sem avaliações"}
                      </p>
                      {blockedWorkerIds.has(worker.id) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                          onClick={() =>
                            setConfirmUnblock(
                              workerRestrictions.get(worker.id)!
                            )
                          }
                        >
                          <ShieldSlash size={14} />
                          Desbloquear
                        </Button>
                      ) : worker.companyId &&
                        blockedCompanyIds.has(worker.companyId) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled
                          title="Desbloqueie a empresa na aba Empresas"
                        >
                          <Lock size={14} />
                          Empresa bloqueada
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                          onClick={() => startBlockWorker(worker)}
                        >
                          <ShieldSlash size={14} />
                          Bloquear
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {!isLoading && !error && tab === "companies" && (
        <>
          {filteredCompanies.length === 0 ? (
            <div className="text-center py-20">
              <div className="flex justify-center mb-4 text-muted-foreground">
                <Buildings size={40} weight="thin" />
              </div>
              <p className="text-muted-foreground text-sm">
                {targets?.companies.length === 0
                  ? "Nenhuma empresa mapeada ainda. Empresas aparecem aqui quando um prestador delas enviar um orçamento neste condomínio."
                  : "Nenhuma empresa encontrada com essa busca."}
              </p>
            </div>
          ) : (
            <>
              <div className="hidden rounded-xl border border-border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Prestadores</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCompanies.map((company) => (
                      <TableRow key={company.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="flex size-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 shrink-0">
                              <Buildings size={16} weight="duotone" />
                            </div>
                            <p className="truncate text-sm font-medium">
                              {company.name}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {workerCountByCompany.get(company.id) ?? 0}{" "}
                            prestador(es)
                          </span>
                        </TableCell>
                        <TableCell>
                          {blockedCompanyIds.has(company.id) ? (
                            <Badge className="bg-red-500/15 text-red-500">
                              Bloqueada
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-500/15 text-emerald-500">
                              Ativa
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end">
                            {blockedCompanyIds.has(company.id) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                                onClick={() =>
                                  setConfirmUnblock(
                                    companyRestrictions.get(company.id)!
                                  )
                                }
                              >
                                <Lock size={14} />
                                Desbloquear
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                                onClick={() => startBlockCompany(company)}
                              >
                                <Lock size={14} />
                                Bloquear
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-3 md:hidden">
                {filteredCompanies.map((company) => (
                  <div
                    key={company.id}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex size-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 shrink-0">
                        <Buildings size={16} weight="duotone" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {company.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {workerCountByCompany.get(company.id) ?? 0}{" "}
                          prestador(es)
                        </p>
                      </div>
                      {blockedCompanyIds.has(company.id) ? (
                        <Badge className="bg-red-500/15 text-red-500">
                          Bloqueada
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-3 flex justify-end border-t border-border/60 pt-3">
                      {blockedCompanyIds.has(company.id) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                          onClick={() =>
                            setConfirmUnblock(
                              companyRestrictions.get(company.id)!
                            )
                          }
                        >
                          <Lock size={14} />
                          Desbloquear
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                          onClick={() => startBlockCompany(company)}
                        >
                          <Lock size={14} />
                          Bloquear
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <RestrictionDialogs
        blockTarget={blockTarget}
        blockReason={blockReason}
        onBlockReasonChange={setBlockReason}
        busyId={busyId}
        onBlock={handleBlock}
        onCloseBlock={() => {
          setBlockTarget(null);
          setBlockReason("");
        }}
        confirmUnblock={confirmUnblock}
        onUnblock={handleUnblock}
        onCloseUnblock={() => setConfirmUnblock(null)}
      />
    </div>
  );
}