"use client";

import { useState } from "react";
import {
  RequestStatus,
  CondominiumRole,
  GlobalRole,
} from "@condo-app/shared-types";
import type { IRequest } from "@condo-app/shared-types";
import { updateRequestStatus } from "@/services/requests";
import { Button } from "@/components/ui/button";
import { WarningCircle, Check, X, ArrowClockwise } from "@phosphor-icons/react";

type Transition = {
  to: RequestStatus;
  label: string;
  variant: "primary" | "secondary" | "destructive";
  icon: React.ReactNode;
};

/**
 * Espelho do `ALLOWED_TRANSITIONS` do backend (request.service.ts).
 *
 * Duas diferenças em relação à versão antiga, ambas decididas no WORKER_FLOW:
 * - `BUDGETING → APPROVED` não é botão de status: passa pela aprovação do
 *   orçamento no painel de propostas (decisão 4), que também atribui o
 *   prestador;
 * - os atalhos de síndico `→ COMPLETED` a partir de `OPEN/PENDING/BUDGETING/
 *   APPROVED/IN_PROGRESS` foram removidos; só quem executa valida (`VALIDATING`).
 *
 * O prestador entra com as três transições dele e nada mais: ele não abre,
 * cancela nem conclui por status.
 */
const TRANSITIONS_BY_ROLE: Record<string, Record<string, Transition[]>> = {
  [CondominiumRole.SYNDIC]: {
    [RequestStatus.OPEN]: [
      {
        to: RequestStatus.PENDING,
        label: "Aprovar Solicitação",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Recusar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.PENDING]: [
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar Solicitação",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.BUDGETING]: [
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar Solicitação",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.APPROVED]: [
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar Solicitação",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.IN_PROGRESS]: [
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar Solicitação",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.VALIDATING]: [
      {
        to: RequestStatus.COMPLETED,
        label: "Confirmar Conclusão",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
      {
        to: RequestStatus.ADJUSTING,
        label: "Pedir Ajustes",
        variant: "secondary",
        icon: <ArrowClockwise size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.ADJUSTING]: [
      {
        to: RequestStatus.BUDGETING,
        label: "Reabrir Cotação",
        variant: "primary",
        icon: <ArrowClockwise size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.COMPLETED]: [
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
  },
  [GlobalRole.PLATFORM_ADMIN]: {
    [RequestStatus.OPEN]: [
      {
        to: RequestStatus.PENDING,
        label: "Aprovar Solicitação",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.PENDING]: [
      {
        to: RequestStatus.BUDGETING,
        label: "Abrir Cotação",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.BUDGETING]: [
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.APPROVED]: [
      {
        to: RequestStatus.IN_PROGRESS,
        label: "Iniciar Execução",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.IN_PROGRESS]: [
      {
        to: RequestStatus.VALIDATING,
        label: "Marcar para Validação",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.VALIDATING]: [
      {
        to: RequestStatus.COMPLETED,
        label: "Concluir",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
      {
        to: RequestStatus.ADJUSTING,
        label: "Pedir Ajustes",
        variant: "secondary",
        icon: <ArrowClockwise size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.ADJUSTING]: [
      {
        to: RequestStatus.BUDGETING,
        label: "Reabrir Cotação",
        variant: "primary",
        icon: <ArrowClockwise size={16} weight="bold" />,
      },
      {
        to: RequestStatus.IN_PROGRESS,
        label: "Retomar Execução",
        variant: "secondary",
        icon: <Check size={16} weight="bold" />,
      },
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
    [RequestStatus.COMPLETED]: [
      {
        to: RequestStatus.CANCELED,
        label: "Cancelar",
        variant: "destructive",
        icon: <X size={16} weight="bold" />,
      },
    ],
  },
  [GlobalRole.WORKER]: {
    [RequestStatus.APPROVED]: [
      {
        to: RequestStatus.IN_PROGRESS,
        label: "Iniciar Execução",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
    ],
    [RequestStatus.IN_PROGRESS]: [
      {
        to: RequestStatus.VALIDATING,
        label: "Concluir Serviço",
        variant: "primary",
        icon: <Check size={16} weight="bold" />,
      },
    ],
    [RequestStatus.ADJUSTING]: [
      {
        to: RequestStatus.IN_PROGRESS,
        label: "Retomar Execução",
        variant: "primary",
        icon: <ArrowClockwise size={16} weight="bold" />,
      },
    ],
  },
};

export function StatusActions({
  request,
  userRole,
  onStatusChange,
}: {
  request: IRequest;
  userRole: string;
  onStatusChange: () => void;
}) {
  const [isLoading, setIsLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const available =
    TRANSITIONS_BY_ROLE[userRole]?.[request.status] ?? [];

  if (available.length === 0) return null;

  const handleTransition = async (to: RequestStatus) => {
    setIsLoading(to);
    setError(null);
    try {
      await updateRequestStatus(request.id, { status: to });
      onStatusChange();
    } catch {
      setError("Erro ao atualizar status. Tente novamente.");
    } finally {
      setIsLoading(null);
    }
  };

  return (
    <div className="space-y-3">
      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {available.map((t) => (
          <Button
            key={t.to}
            variant={
              t.variant === "destructive"
                ? "outline"
                : t.variant === "primary"
                  ? "primary"
                  : "secondary"
            }
            size="sm"
            isLoading={isLoading === t.to}
            onClick={() => handleTransition(t.to)}
            className={
              t.variant === "destructive"
                ? "border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                : ""
            }
          >
            {t.icon}
            {t.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
