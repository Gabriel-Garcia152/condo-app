"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  WarningCircle,
  Check,
  X,
  ShieldCheck,
  ShieldSlash,
} from "@phosphor-icons/react";
import type { IMember } from "@condo-app/shared-types";
import {
  MembershipStatus,
  CondominiumRole,
  GlobalRole,
  type EffectiveRole,
} from "@condo-app/shared-types";
import { listMembers, updateUserAccess } from "@/services/users";
import { getCondominium } from "@/services/condominium";
import { getUpdateAccessErrorMessage } from "@/lib/error-handler";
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
    className: "bg-amber-500/15 text-amber-500",
  },
  [MembershipStatus.APPROVED]: {
    label: "Aprovado",
    className: "bg-emerald-500/15 text-emerald-500",
  },
  [MembershipStatus.REJECTED]: {
    label: "Recusado",
    className: "bg-red-500/15 text-red-500",
  },
};

const ROLE_LABELS: Record<EffectiveRole, string> = {
  [CondominiumRole.RESIDENT]: "Morador",
  [CondominiumRole.SYNDIC]: "Síndico",
  [GlobalRole.PLATFORM_ADMIN]: "Admin",
  [GlobalRole.WORKER]: "Prestador",
};

function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

function formatDateShort(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(date));
}

function MemberActionButtons({
  member,
  showLabels,
  isLoading,
  onAction,
}: {
  member: IMember;
  showLabels: boolean;
  isLoading: boolean;
  onAction: (memberId: string, status: MembershipStatus) => void;
}) {
  const labelClass = showLabels ? "" : "hidden lg:inline";

  if (member.status === MembershipStatus.PENDING) {
    return (
      <>
        <Button
          size="sm"
          onClick={() => onAction(member.id, MembershipStatus.APPROVED)}
          isLoading={isLoading}
        >
          <Check size={16} weight="bold" />
          <span className={labelClass}>Aprovar</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onAction(member.id, MembershipStatus.REJECTED)}
          isLoading={isLoading}
        >
          <X size={16} weight="bold" />
          <span className={labelClass}>Recusar</span>
        </Button>
      </>
    );
  }

  if (member.status === MembershipStatus.APPROVED) {
    return (
      <Button
        size="sm"
        variant="outline"
        className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
        onClick={() => onAction(member.id, MembershipStatus.REJECTED)}
        isLoading={isLoading}
      >
        <ShieldSlash size={16} />
        <span className={labelClass}>Revogar acesso</span>
      </Button>
    );
  }

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={() => onAction(member.id, MembershipStatus.APPROVED)}
      isLoading={isLoading}
    >
      <ShieldCheck size={16} />
      <span className={labelClass}>Aprovar</span>
    </Button>
  );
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
    user?.role === CondominiumRole.SYNDIC || user?.role === GlobalRole.PLATFORM_ADMIN;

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
          Apenas síndicos e administradores podem gerenciar moradores.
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

  return (
    <div>
      <div className="flex items-center gap-3 min-w-0 mb-6">
        <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 shrink-0">
          <Users size={22} weight="duotone" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold truncate">Moradores</h1>
          <p className="text-sm text-muted-foreground truncate">
            {condominiumName ?? "Moradores e candidatos do condomínio"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto flex-nowrap [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] mb-6">
        {STATUS_FILTERS.map((filter) => (
          <button
            key={filter.value}
            onClick={() => setStatusFilter(filter.value)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === filter.value
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400 mb-4">
          <WarningCircle size={20} className="shrink-0" />
          <span>{actionError}</span>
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

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={20} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!isLoading && !error && members.length === 0 && (
        <div className="text-center py-20">
          <div className="flex justify-center mb-4 text-muted-foreground">
            <Users size={40} weight="thin" />
          </div>
          <p className="text-muted-foreground text-sm">
            {statusFilter
              ? "Nenhum morador encontrado com esse status."
              : "Nenhum morador ou candidato encontrado."}
          </p>
        </div>
      )}

      {!isLoading && !error && members.length > 0 && (
        <>
        <div className="hidden rounded-xl border border-border md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Morador</TableHead>
                <TableHead>Perfil</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Solicitado em</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => {
                const status = STATUS_CONFIG[member.status];
                return (
                  <TableRow key={member.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar>
                          <AvatarFallback>
                            {member.name
                              .split(" ")
                              .map((part) => part[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {member.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {member.email}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-muted-foreground">
                        {ROLE_LABELS[member.role] ?? member.role}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge className={status.className}>
                        {status.label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <p className="text-xs text-muted-foreground leading-5">
                        <span className="hidden sm:inline">
                          {formatDate(member.createdAt)}
                          {member.approvedAt
                            ? ` • Aprovado em ${formatDate(member.approvedAt)}`
                            : ""}
                        </span>
                        <span className="sm:hidden">
                          <span className="block whitespace-nowrap">
                            {formatDateShort(member.createdAt)}
                          </span>
                          {member.approvedAt ? (
                            <span className="block whitespace-nowrap text-[11px]">
                              Aprovado {formatDateShort(member.approvedAt)}
                            </span>
                          ) : null}
                        </span>
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        <MemberActionButtons
                          member={member}
                          showLabels={false}
                          isLoading={pendingAction === member.id}
                          onAction={handleAction}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="flex flex-col gap-3 md:hidden">
          {members.map((member) => {
            const status = STATUS_CONFIG[member.status];
            return (
              <div
                key={member.id}
                className="rounded-xl border border-border bg-card p-4"
              >
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarFallback>
                      {member.name
                        .split(" ")
                        .map((part) => part[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {member.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {member.email}
                    </p>
                  </div>
                  <Badge className={status.className}>{status.label}</Badge>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <p className="text-xs text-muted-foreground leading-5">
                    {formatDateShort(member.createdAt)}
                    {member.approvedAt
                      ? ` • Aprovado ${formatDateShort(member.approvedAt)}`
                      : ""}
                  </p>
                  <MemberActionButtons
                    member={member}
                    showLabels
                    isLoading={pendingAction === member.id}
                    onAction={handleAction}
                  />
                </div>
              </div>
            );
          })}
        </div>
        </>
      )}
    </div>
  );
}