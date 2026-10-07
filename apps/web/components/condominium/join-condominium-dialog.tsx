"use client";

import { useMemo, useState } from "react";
import { Buildings, WarningCircle } from "@phosphor-icons/react";
import type { ICondominium } from "@condo-app/shared-types";
import {
  indexApprovedMemberships,
  getCondominiumLinkState,
  getJoinBlockedReason,
} from "@/lib/condominium-link";
import { useAuth } from "@/providers/auth-context";
import { joinCondominium } from "@/services/condominium";
import { getJoinCondominiumErrorMessage } from "@/lib/error-handler";
import { CondominiumSearch } from "@/components/condominium/condominium-search";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface JoinCondominiumDialogProps {
  /** Quando controlado, o botão fica escondido e o diálogo é aberto pelo pai. */
  trigger?: React.ReactNode;
  /**
   * Abre por fora do componente. Quem mora dentro de um `DropdownMenu` precisa
   * disso: o item do menu não pode ser `DialogTrigger`, porque o Radix fecha o
   * menu no `select` e o diálogo abriria junto com a animação de saída.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Solicitação de entrada em um condomínio.
 *
 * Vive num diálogo (e não na tela de bloqueio do painel) porque o pedido não é
 * um estado de bloqueio: um morador já aprovado em um condomínio também pode
 * pedir entrada em outros, e antes dessa extração não havia caminho de tela
 * para isso — o backend aceitava, a UI não deixava chegar. Ver seção 6.1 do
 * plano.
 */
export function JoinCondominiumDialog({
  trigger,
  open: controlledOpen,
  onOpenChange,
}: JoinCondominiumDialogProps) {
  const { user } = useAuth();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [selected, setSelected] = useState<ICondominium | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const approved = useMemo(
    () => indexApprovedMemberships(user?.memberships),
    [user?.memberships]
  );

  const linkState = getCondominiumLinkState(selected?.id ?? null, approved);
  const alreadyApproved = linkState.isApproved;
  const blockedReason = getJoinBlockedReason(linkState);

  const reset = () => {
    setSelected(null);
    setError(null);
    setPending(false);
  };

  const handleJoin = async () => {
    if (!selected || alreadyApproved) return;

    setIsJoining(true);
    setError(null);
    try {
      await joinCondominium(selected.id);
      // Não escreve o status do pedido no contexto: `membershipStatus` é o
      // status do vínculo **ativo**, não deste pedido novo. Sobrescrevê-lo
      // trancaria no painel (`isBlocked`) um morador que continua aprovado no
      // condomínio em que já está — o oposto do objetivo de pedir entrada em
      // mais um. Trocar de condomínio automaticamente também não: a aprovação
      // é do síndico receptor.
      setPending(true);
    } catch (err: unknown) {
      setError(getJoinCondominiumErrorMessage(err));
    } finally {
      setIsJoining(false);
    }
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) reset();
  };

  if (!user) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar condomínio</DialogTitle>
          <DialogDescription>
            Busque o condomínio e solicite entrada. A solicitação fica pendente
            até a aprovação de um síndico ou do administrador.
          </DialogDescription>
        </DialogHeader>

        {pending ? (
          <div className="rounded-xl border border-amber-900/40 bg-amber-950/30 p-4 text-sm text-amber-300">
            Solicitação enviada. Ela aparece em{" "}
            <strong>Moradores → solicitações</strong> para o administrador
            aprovar. Assim que for aprovada, o condomínio entra no seletor ao
            lado.
          </div>
        ) : (
          <div className="space-y-4">
            <CondominiumSearch onSelect={setSelected} error={undefined} />

            {selected && (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-950/50 text-blue-400">
                  <Buildings size={18} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {selected.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {selected.address}
                  </p>
                </div>
              </div>
            )}

            {blockedReason && (
              <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
                <WarningCircle
                  size={18}
                  className="shrink-0"
                  aria-hidden
                />
                <span>{blockedReason}</span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-900/30 bg-red-950/30 p-4 text-sm text-red-400">
                <WarningCircle size={20} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {pending ? (
            <Button type="button" onClick={() => handleOpenChange(false)}>
              Fechar
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleJoin}
                isLoading={isJoining}
                disabled={!selected || alreadyApproved}
              >
                Solicitar entrada
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
