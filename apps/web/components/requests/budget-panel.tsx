"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BudgetStatus,
  CondominiumRole,
  GlobalRole,
  RequestStatus,
} from "@condo-app/shared-types";
import type {
  IBudget,
  ICondominiumRestriction,
  IRequest,
} from "@condo-app/shared-types";
import {
  approveBudget,
  createBudget,
  deleteBudget,
  listBudgets,
  updateBudget,
} from "@/services/budgets";
import {
  createRestriction,
  deleteRestriction,
  listRestrictions,
} from "@/services/restrictions";
import { RestrictionDialogs, type BlockTargetState } from "@/components/bloqueios/restriction-dialogs";
import { getErrorMessage } from "@/lib/error-handler";
import { getAreaLabel } from "@/lib/service-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Buildings,
  Check,
  Clock,
  CurrencyCircleDollar,
  Lock,
  NotePencil,
  Phone,
  Plus,
  ShieldSlash,
  Star,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const BUDGET_STATUS_LABELS: Record<string, string> = {
  [BudgetStatus.SUBMITTED]: "Enviada",
  [BudgetStatus.APPROVED]: "Aprovada",
  [BudgetStatus.REJECTED]: "Rejeitada",
};

const BUDGET_STATUS_STYLE: Record<string, string> = {
  [BudgetStatus.SUBMITTED]:
    "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  [BudgetStatus.APPROVED]:
    "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  [BudgetStatus.REJECTED]:
    "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
};

const BUDGET_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Revise a proposta e tente novamente.",
  403: "Você não tem permissão para esta ação.",
  404: "Proposta ou solicitação não encontrada.",
  409: "A cotação mudou — recarregue a página e tente de novo.",
};

function formatDateTime(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

/**
 * Painel de Orçamentos (WORKER_FLOW — decisão 7).
 *
 * O backend já aplica a visibilidade (decisão 2/Q1): o prestador recebe só a
 * própria proposta, o morador só o aprovado depois da contratação e o
 * síndico/admin todas. Aqui só espelhamos quem pode propor, editar, retirar e
 * aprovar — e é aqui que mora a única forma de `BUDGETING → APPROVED`
 * (decisão 4), sem atalho de status.
 */
export function BudgetPanel({
  request,
  userRole,
  userId,
  onChanged,
}: {
  request: IRequest;
  userRole: string;
  userId?: string;
  onChanged?: () => void;
}) {
  const [budgets, setBudgets] = useState<IBudget[] | null>(null);
  const [restrictions, setRestrictions] = useState<
    ICondominiumRestriction[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<IBudget | null>(null);
  const [price, setPrice] = useState("");
  const [estimatedDays, setEstimatedDays] = useState("");
  const [startDate, setStartDate] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [confirmApprove, setConfirmApprove] = useState<IBudget | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<IBudget | null>(null);
  const [blockTarget, setBlockTarget] = useState<BlockTargetState | null>(null);
  const [blockReason, setBlockReason] = useState("");
  const [confirmUnblock, setConfirmUnblock] =
    useState<ICondominiumRestriction | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const isWorker = userRole === GlobalRole.WORKER;
  const isManager =
    userRole === CondominiumRole.SYNDIC ||
    userRole === GlobalRole.PLATFORM_ADMIN;
  const isResident = userRole === CondominiumRole.RESIDENT;

  const refresh = useCallback(async () => {
    try {
      const data = await listBudgets(request.id);
      setBudgets(data);
      setError(null);
    } catch (err: unknown) {
      setError(getErrorMessage(err, BUDGET_MESSAGES));
    }
  }, [request.id]);

  const refreshRestrictions = useCallback(async () => {
    if (!isManager) return;
    try {
      setRestrictions(await listRestrictions(request.condominiumId));
    } catch {
      // Lista auxiliar: falha não pode quebrar o painel.
    }
  }, [isManager, request.condominiumId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    void refreshRestrictions();
  }, [refresh, refreshRestrictions]);

  const myBudget =
    isWorker && budgets
      ? budgets.find((b) => b.workerId === userId)
      : undefined;
  const quotingOpen =
    request.status === RequestStatus.PENDING ||
    request.status === RequestStatus.BUDGETING;
  const canQuote = isWorker && !myBudget && quotingOpen;
  const canManageOwn =
    isWorker &&
    myBudget != null &&
    myBudget.status === BudgetStatus.SUBMITTED &&
    request.status === RequestStatus.BUDGETING;
  const canApprove = isManager && request.status === RequestStatus.BUDGETING;

  const blockedWorkerIds = new Set(
    (restrictions ?? []).map((r) => r.workerId).filter(Boolean)
  );
  const blockedCompanyIds = new Set(
    (restrictions ?? []).map((r) => r.companyId).filter(Boolean)
  );

  const resetForm = () => {
    setPrice("");
    setEstimatedDays("");
    setStartDate("");
    setDescription("");
    setFormError(null);
  };

  const openCreate = () => {
    setEditing(null);
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (budget: IBudget) => {
    setEditing(budget);
    setPrice(String(budget.price));
    setEstimatedDays(String(budget.estimatedDays));
    setStartDate(budget.startDate ? String(budget.startDate).slice(0, 10) : "");
    setDescription(budget.description);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(price);
    const days = Number(estimatedDays);
    if (!value || value <= 0 || !days || days < 1 || !description.trim()) {
      setFormError("Preencha valor, prazo e descrição da proposta.");
      return;
    }

    setFormError(null);
    setIsSaving(true);
    try {
      const payload = {
        price: value,
        estimatedDays: days,
        startDate: startDate || undefined,
        description: description.trim(),
      };
      if (editing) {
        await updateBudget(editing.id, payload);
        setNotice("Proposta atualizada.");
      } else {
        await createBudget(request.id, payload);
        setNotice("Proposta enviada.");
      }
      setFormOpen(false);
      await refresh();
      onChanged?.();
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, BUDGET_MESSAGES));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!confirmRemove) return;
    setBusyId(confirmRemove.id);
    try {
      await deleteBudget(confirmRemove.id);
      setConfirmRemove(null);
      setNotice("Proposta retirada da cotação.");
      await refresh();
      onChanged?.();
    } catch (err: unknown) {
      setError(getErrorMessage(err, BUDGET_MESSAGES));
      setConfirmRemove(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async () => {
    if (!confirmApprove) return;
    setBusyId(confirmApprove.id);
    try {
      await approveBudget(request.id, confirmApprove.id);
      setConfirmApprove(null);
      setNotice("Orçamento aprovado — prestador atribuído.");
      await refresh();
      onChanged?.();
    } catch (err: unknown) {
      setError(getErrorMessage(err, BUDGET_MESSAGES));
      setConfirmApprove(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleBlock = async () => {
    if (!blockTarget) return;
    setBusyId("block");
    try {
      await createRestriction(request.condominiumId, {
        ...blockTarget.payload,
        reason: blockReason.trim() || undefined,
      });
      setBlockTarget(null);
      setBlockReason("");
      setNotice("Bloqueio aplicado a este condomínio.");
      await refreshRestrictions();
      onChanged?.();
    } catch (err: unknown) {
      setError(getErrorMessage(err, BUDGET_MESSAGES));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async () => {
    if (!confirmUnblock) return;
    setBusyId(confirmUnblock.id);
    try {
      await deleteRestriction(
        request.condominiumId,
        confirmUnblock.id
      );
      setConfirmUnblock(null);
      setNotice("Bloqueio removido.");
      await refreshRestrictions();
      onChanged?.();
    } catch (err: unknown) {
      setError(getErrorMessage(err, BUDGET_MESSAGES));
      setConfirmUnblock(null);
    } finally {
      setBusyId(null);
    }
  };

  // Morador só enxerga o orçamento aprovado depois da contratação (Q1): sem
  // nada visível, a seção some em vez de mostrar um estado vazio.
  if (isResident && (!budgets || budgets.length === 0)) return null;

  const emptyText = isWorker
    ? canQuote
      ? "Você ainda não enviou proposta para esta solicitação."
      : "Sua proposta aparece aqui."
    : isManager
      ? "Nenhuma proposta recebida ainda."
      : "O orçamento aprovado aparece aqui após a contratação.";

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <CurrencyCircleDollar size={18} weight="duotone" />
            Orçamentos
          </CardTitle>
          {canQuote && (
            <Button size="sm" onClick={openCreate}>
              <Plus size={14} weight="bold" />
              Enviar proposta
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-green-100 bg-green-50 p-3 text-sm text-green-800 dark:border-green-900/30 dark:bg-green-950/30 dark:text-green-400">
            <Check size={18} className="shrink-0" weight="bold" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/30 dark:bg-red-950/30 dark:text-red-400">
            <WarningCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {budgets === null && !error && (
          <p className="text-sm text-muted-foreground">Carregando propostas…</p>
        )}

        {budgets !== null && budgets.length === 0 && (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        )}

        {budgets?.map((budget) => (
          <div
            key={budget.id}
            className={`space-y-3 rounded-xl border p-4 ${
              budget.status === BudgetStatus.APPROVED
                ? "border-green-200 bg-green-50/50 dark:border-green-900/40 dark:bg-green-950/20"
                : budget.status === BudgetStatus.REJECTED
                  ? "border-zinc-200 opacity-70 dark:border-zinc-800"
                  : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">
                    {budget.workerName ?? "Prestador"}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      BUDGET_STATUS_STYLE[budget.status] ??
                      "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {BUDGET_STATUS_LABELS[budget.status] ?? budget.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {budget.workerTrade && (
                    <span>{getAreaLabel(budget.workerTrade)}</span>
                  )}
                  {budget.workerPhone && (
                    <a
                      href={`tel:${budget.workerPhone}`}
                      className="flex items-center gap-1 hover:text-foreground"
                    >
                      <Phone size={12} />
                      {budget.workerPhone}
                    </a>
                  )}
                  {budget.workerCompanyName && (
                    <span className="flex items-center gap-1">
                      <Buildings size={12} />
                      {budget.workerCompanyName}
                    </span>
                  )}
                  {budget.workerRatingCount != null &&
                    budget.workerRatingCount > 0 &&
                    budget.workerRatingAvg != null && (
                      <span className="flex items-center gap-1">
                        <Star
                          size={12}
                          weight="fill"
                          className="text-amber-500"
                        />
                        {budget.workerRatingAvg.toFixed(1)} (
                        {budget.workerRatingCount})
                      </span>
                    )}
                </div>
              </div>

              <div className="text-right">
                <div className="text-lg font-bold">{brl.format(budget.price)}</div>
                <div className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                  <Clock size={12} />
                  {budget.estimatedDays} dia
                  {budget.estimatedDays > 1 ? "s" : ""}
                  {budget.startDate
                    ? ` • início ${formatDateTime(budget.startDate).replace(/,.*/, "")}`
                    : ""}
                </div>
              </div>
            </div>

            <p className="whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-400">
              {budget.description}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                Enviada em {formatDateTime(budget.createdAt)}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {canManageOwn && budget.workerId === userId && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(budget)}
                    >
                      <NotePencil size={14} />
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                      onClick={() => setConfirmRemove(budget)}
                    >
                      <Trash size={14} />
                      Retirar proposta
                    </Button>
                  </>
                )}

                {canApprove &&
                  budget.status === BudgetStatus.SUBMITTED && (
                    <Button
                      size="sm"
                      onClick={() => setConfirmApprove(budget)}
                    >
                      <Check size={14} weight="bold" />
                      Aprovar proposta
                    </Button>
                  )}

                {isManager && budget.workerId && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={blockedWorkerIds.has(budget.workerId)}
                    className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                    onClick={() =>
                      setBlockTarget({
                        title: "Bloquear prestador?",
                        description: `${budget.workerName ?? "Este prestador"} deixará de ver e cotar solicitações neste condomínio (o vínculo com a empresa não é afetado).`,
                        payload: { workerId: budget.workerId },
                      })
                    }
                  >
                    <ShieldSlash size={14} />
                    {blockedWorkerIds.has(budget.workerId)
                      ? "Prestador bloqueado"
                      : "Bloquear prestador"}
                  </Button>
                )}

                {isManager &&
                  budget.workerCompanyId &&
                  budget.workerCompanyName && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={blockedCompanyIds.has(budget.workerCompanyId)}
                      className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                      onClick={() =>
                        setBlockTarget({
                          title: "Bloquear empresa?",
                          description: `Todos os prestadores de ${budget.workerCompanyName} deixarão de ver e cotar solicitações neste condomínio.`,
                          payload: { companyId: budget.workerCompanyId },
                        })
                      }
                    >
                      <Lock size={14} />
                      {blockedCompanyIds.has(budget.workerCompanyId)
                        ? "Empresa bloqueada"
                        : "Bloquear empresa"}
                    </Button>
                  )}
              </div>
            </div>
          </div>
        ))}

        {isManager && restrictions !== null && (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center gap-2">
              <ShieldSlash size={16} />
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Bloqueios do condomínio
              </h4>
            </div>

            {restrictions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum bloqueio ativo.
              </p>
            ) : (
              <div className="space-y-2">
                {restrictions.map((restriction) => (
                  <div
                    key={restriction.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/40"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        {restriction.workerId ? (
                          <ShieldSlash size={14} className="shrink-0" />
                        ) : (
                          <Buildings size={14} className="shrink-0" />
                        )}
                        <span className="truncate">
                          {restriction.workerName ??
                            restriction.companyName ??
                            "Bloqueio"}
                        </span>
                      </div>
                      {restriction.reason && (
                        <p className="truncate text-xs text-muted-foreground">
                          {restriction.reason}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmUnblock(restriction)}
                    >
                      Remover
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>

      {/* Formulário de proposta (criar/editar) */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? "Editar proposta" : "Enviar proposta"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Ajuste os valores enquanto a cotação estiver aberta."
                : "Informe valor, prazo e descrição do serviço oferecido."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/30 dark:bg-red-950/30 dark:text-red-400">
                <WarningCircle size={18} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Valor (R$)"
                type="number"
                step="0.01"
                min="0.01"
                required
                disabled={isSaving}
                placeholder="Ex: 250,00"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
              <Input
                label="Prazo (dias)"
                type="number"
                min="1"
                step="1"
                required
                disabled={isSaving}
                placeholder="Ex: 3"
                value={estimatedDays}
                onChange={(e) => setEstimatedDays(e.target.value)}
              />
            </div>

            <Input
              label="Data de início (opcional)"
              type="date"
              disabled={isSaving}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />

            <div className="flex flex-col gap-1.5 w-full">
              <label
                htmlFor="budget-description"
                className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Descrição
              </label>
              <textarea
                id="budget-description"
                placeholder="O que está incluso no orçamento..."
                required
                disabled={isSaving}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                className="flex w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 transition-all placeholder:text-zinc-400 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 resize-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-blue-500 dark:focus:ring-blue-500"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFormOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" isLoading={isSaving}>
                {editing ? "Salvar" : "Enviar proposta"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de aprovação (decisão 4) */}
      <Dialog
        open={confirmApprove !== null}
        onOpenChange={(open) => !open && setConfirmApprove(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprovar esta proposta?</DialogTitle>
            <DialogDescription>
              {confirmApprove
                ? `As demais propostas serão rejeitadas e ${confirmApprove.workerName ?? "este prestador"} passará a ser o prestador desta solicitação.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmApprove(null)}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              isLoading={busyId === confirmApprove?.id}
              onClick={handleApprove}
            >
              Aprovar proposta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de retirada da proposta */}
      <Dialog
        open={confirmRemove !== null}
        onOpenChange={(open) => !open && setConfirmRemove(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Retirar sua proposta?</DialogTitle>
            <DialogDescription>
              A proposta será removida da cotação e você poderá enviar outra
              enquanto a cotação estiver aberta.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmRemove(null)}
            >
              Manter proposta
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
              isLoading={busyId === confirmRemove?.id}
              onClick={handleRemove}
            >
              Retirar proposta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogos compartilhados de bloqueio/desbloqueio (decisão 8) */}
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
    </Card>
  );
}
