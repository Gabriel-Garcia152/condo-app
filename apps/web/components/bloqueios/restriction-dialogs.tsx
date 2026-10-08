"use client";

import type { ICondominiumRestriction } from "@condo-app/shared-types";
import type { IRestrictionTarget } from "@/services/restrictions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ShieldSlash } from "@phosphor-icons/react";

export interface BlockTargetState {
  title: string;
  description: string;
  payload: IRestrictionTarget;
}

/**
 * Diálogos compartilhados de bloqueio/desbloqueio (decisão 8). Usados pela
 * tela dedicada do síndico (`/dashboard/bloqueios`) e pelo painel de
 * orçamentos — o fluxo de bloqueio é um só em todo o app.
 */
export function RestrictionDialogs({
  blockTarget,
  blockReason,
  onBlockReasonChange,
  busyId,
  onBlock,
  onCloseBlock,
  confirmUnblock,
  onUnblock,
  onCloseUnblock,
}: {
  blockTarget: BlockTargetState | null;
  blockReason: string;
  onBlockReasonChange: (value: string) => void;
  busyId: string | null;
  onBlock: () => void;
  onCloseBlock: () => void;
  confirmUnblock: ICondominiumRestriction | null;
  onUnblock: () => void;
  onCloseUnblock: () => void;
}) {
  return (
    <>
      {/* Confirmação de bloqueio (decisão 8) */}
      <Dialog
        open={blockTarget !== null}
        onOpenChange={(open) => !open && onCloseBlock()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{blockTarget?.title}</DialogTitle>
            <DialogDescription>{blockTarget?.description}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5 w-full">
            <label
              htmlFor="block-reason"
              className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Motivo (opcional)
            </label>
            <textarea
              id="block-reason"
              placeholder="Ex: serviço mal executado..."
              disabled={busyId === "block"}
              value={blockReason}
              onChange={(e) => onBlockReasonChange(e.target.value)}
              rows={3}
              className="flex w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 transition-all placeholder:text-zinc-400 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 resize-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:border-blue-500 dark:focus:ring-blue-500"
            />
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={onCloseBlock}>
              Cancelar
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
              isLoading={busyId === "block"}
              onClick={onBlock}
            >
              <ShieldSlash size={14} />
              Bloquear
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de remoção de bloqueio */}
      <Dialog
        open={confirmUnblock !== null}
        onOpenChange={(open) => !open && onCloseUnblock()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remover bloqueio?</DialogTitle>
            <DialogDescription>
              {confirmUnblock
                ? `${confirmUnblock.workerName ?? confirmUnblock.companyName ?? "Este alvo"} voltará a ver e cotar solicitações neste condomínio.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={onCloseUnblock}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              isLoading={busyId === confirmUnblock?.id}
              onClick={onUnblock}
            >
              Remover bloqueio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}