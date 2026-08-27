"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  ArrowLeft,
  WarningCircle,
  Check,
  X,
  ShieldCheck,
  ShieldSlash,
} from "@phosphor-icons/react";
import type { IMember } from "@condo-app/shared-types";
import { MembershipStatus, UserRole } from "@condo-app/shared-types";
import { listMembers, updateUserAccess } from "@/services/users";
import { getCondominium } from "@/services/condominium";
import { getUpdateAccessErrorMessage } from "@/lib/error-handler";
import { useAuth } from "@/providers/auth-context";
import { Button } from "@/components/ui/button";

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Todos" },
  { value: MembershipStatus.PENDING, label: "Pendentes" },
  { value: MembershipStatus.APPROVED, label: "Aprovados" },
  { value: MembershipStatus.REJECTED, label: "Recusados" },
];

const STATUS_CONFIG: Record<
  MembershipStatus,
  { label: string; className: string }
> = {
  [MembershipStatus.PENDING]: {
    label: "Pendente",
    className: "bg-amber-950/50 text-amber-400",
  },
  [MembershipStatus.APPROVED]: {
    label: "Aprovado",
    className: "bg-emerald-950/50 text-emerald-400",
  },
  [MembershipStatus.REJECTED]: {
    label: "Recusado",
    className: "bg-red-950/50 text-red-400",
  },
};

const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.RESIDENT]: "Morador",
  [UserRole.SYNDIC]: "Síndico",
  [UserRole.ADMIN]: "Admin",
  [UserRole.WORKER]: "Prestador",
};

function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

export default function MoradoresPage() {
  const { user } = useAuth();
  const [members, setMembers] = useState<IMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [condominiumName, setCondominiumName] = useState<string | null>(null);

  const canManage =
    user?.role === UserRole.SYNDIC || user?.role === UserRole.ADMIN;

  const fetchMembers = useCallback(async () => {
    if (!user?.condominiumId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await listMembers(
        user.condominiumId,
        statusFilter ? (statusFilter as MembershipStatus) : undefined
      );
      setMembers(data);
    } catch {
      setError("Erro ao carregar moradores. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, [user, statusFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchMembers();
  }, [fetchMembers]);

  useEffect(() => {
    if (!user?.condominiumId || condominiumName) return;

    getCondominium(user.condominiumId)
      .then((c) => setCondominiumName(c.name))
      .catch(() => {});
  }, [user?.condominiumId, condominiumName]);

  const handleAction = async (
    memberId: string,
    status: MembershipStatus
  ) => {
    if (!user?.condominiumId) return;
    setPendingAction(memberId);
    setActionError(null);
    try {
      await updateUserAccess(memberId, {
        status,
        condominiumId: user.condominiumId,
      });
      await fetchMembers();
    } catch (err: unknown) {
      setActionError(getUpdateAccessErrorMessage(err));
    } finally {
      setPendingAction(null);
    }
  };

  if (!user || user.condominiumId === null) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50">
        <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 text-center py-20">
          <p className="text-zinc-500">Você ainda não pertence a um condomínio.</p>
        </div>
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50">
        <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 text-center py-20">
          <div className="flex justify-center mb-4 text-zinc-600">
            <ShieldSlash size={40} weight="thin" />
          </div>
          <p className="text-zinc-500 text-sm">
            Apenas síndicos e administradores podem gerenciar moradores.
          </p>
          <Link
            href="/dashboard"
            className="inline-block mt-4 text-sm text-blue-400 hover:underline"
          >
            Voltar ao painel
          </Link>
        </div>
      </div>
    );
  }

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

        <div className="flex items-center gap-3 min-w-0 mb-2">
          <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 shrink-0">
            <Users size={22} weight="duotone" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold truncate">Moradores</h1>
            <p className="text-sm text-zinc-500 truncate">
              {condominiumName ?? "Moradores e candidatos do condomínio"}
            </p>
          </div>
        </div>

        <div className="mt-6 sm:mt-8 mb-4 sm:mb-6 -mx-4 sm:mx-0">
          <div className="flex items-center gap-2 px-4 sm:px-0 overflow-x-auto flex-nowrap [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.value}
                onClick={() => setStatusFilter(filter.value)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === filter.value
                    ? "bg-zinc-800 text-zinc-100"
                    : "bg-zinc-900 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {actionError && (
          <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400 mb-4">
            <WarningCircle size={20} className="shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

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

        {!isLoading && !error && members.length === 0 && (
          <div className="text-center py-20">
            <div className="flex justify-center mb-4 text-zinc-600">
              <Users size={40} weight="thin" />
            </div>
            <p className="text-zinc-500 text-sm">
              {statusFilter
                ? "Nenhum morador encontrado com esse status."
                : "Nenhum morador ou candidato encontrado."}
            </p>
          </div>
        )}

        {!isLoading && !error && members.length > 0 && (
          <div className="flex flex-col gap-3">
            {members.map((member) => {
              const status = STATUS_CONFIG[member.status];
              return (
                <div
                  key={member.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-zinc-300 font-semibold text-sm">
                      {member.name
                        .split(" ")
                        .map((part) => part[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="truncate text-sm font-medium text-zinc-50">
                          {member.name}
                        </p>
                        <span className="text-xs text-zinc-500">
                          {ROLE_LABELS[member.role] ?? member.role}
                        </span>
                      </div>
                      <p className="truncate text-xs text-zinc-500">
                        {member.email}
                      </p>
                      <p className="text-xs text-zinc-600 mt-0.5">
                        Solicitação em {formatDate(member.createdAt)}
                        {member.approvedAt
                          ? ` • Aprovado em ${formatDate(member.approvedAt)}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${status.className}`}
                    >
                      {status.label}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {member.status === MembershipStatus.PENDING && (
                        <>
                          <Button
                            size="sm"
                            onClick={() =>
                              handleAction(
                                member.id,
                                MembershipStatus.APPROVED
                              )
                            }
                            isLoading={pendingAction === member.id}
                          >
                            <Check size={16} weight="bold" />
                            <span className="hidden sm:inline">Aprovar</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleAction(
                                member.id,
                                MembershipStatus.REJECTED
                              )
                            }
                            isLoading={pendingAction === member.id}
                          >
                            <X size={16} weight="bold" />
                            <span className="hidden sm:inline">Recusar</span>
                          </Button>
                        </>
                      )}
                      {member.status === MembershipStatus.APPROVED && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleAction(
                              member.id,
                              MembershipStatus.REJECTED
                            )
                          }
                          isLoading={pendingAction === member.id}
                        >
                          <ShieldSlash size={16} />
                          <span className="hidden sm:inline">Revogar acesso</span>
                        </Button>
                      )}
                      {member.status === MembershipStatus.REJECTED && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleAction(
                              member.id,
                              MembershipStatus.APPROVED
                            )
                          }
                          isLoading={pendingAction === member.id}
                        >
                          <ShieldCheck size={16} />
                          <span className="hidden sm:inline">Aprovar</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
