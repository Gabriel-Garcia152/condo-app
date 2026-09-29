"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Buildings, CaretUpDown, Plus } from "@phosphor-icons/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { JoinCondominiumDialog } from "@/components/condominium/join-condominium-dialog";
import {
  canSwitchCondominium,
  getActiveCondominiumName,
} from "@/lib/condominium-link";
import { useAuth } from "@/providers/auth-context";

/**
 * Seleção do condomínio ativo — **ponto único** da navegação.
 *
 * Antes o mesmo par (trocar condomínio + adicionar condomínio) aparecia três
 * vezes: header desktop, header mobile e sidebar. No mobile o header ainda
 * disputava espaço com a marca, espremendo o logo. Agora só a sidebar tem o
 * controle, e o header mostra apenas um indicador de contexto, sem ação.
 *
 * Fica no rodapé da sidebar (desktop e drawer mobile) porque o escopo do
 * condomínio é uma escolha de contexto, não uma ação da tela: quem está
 * escrevendo uma solicitação precisa saber qual é, e o rodapé fica visível sem
 * competir com o conteúdo.
 *
 * Mostra a lista mesmo com um único vínculo: nesse caso o item "Adicionar
 * condomínio" é a única forma de chegar ao pedido de entrada, então esconder o
 * menu deixaria o morador sem caminho.
 */
export function CondominiumSelectMenu({ className }: { className?: string }) {
  const { user, switchCondominium } = useAuth();
  const router = useRouter();
  const [isSwitching, setIsSwitching] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  const memberships = user?.memberships ?? [];

  if (!user || !canSwitchCondominium(user.role, memberships.length)) return null;

  const activeName = getActiveCondominiumName(memberships, user.condominiumId);

  const handleChange = async (condominiumId: string) => {
    if (condominiumId === user.condominiumId) return;

    setIsSwitching(true);
    try {
      await switchCondominium(condominiumId);
      // O escopo mudou: tudo que está renderizado pode pertencer ao condomínio
      // anterior, então recarrega em vez de tentar reconciliar.
      router.refresh();
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <div className={className}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={isSwitching}
            aria-label="Selecionar o condomínio ativo"
            className="h-auto w-full justify-start gap-2 px-2.5 py-2 font-normal"
          >
            <Buildings
              size={18}
              weight="duotone"
              className="shrink-0 text-muted-foreground"
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-left">
              {isSwitching
                ? "Trocando..."
                : (activeName ?? "Selecione o condomínio")}
            </span>
            <CaretUpDown
              size={14}
              className="shrink-0 text-muted-foreground"
              aria-hidden
            />
          </Button>
        </DropdownMenuTrigger>

        {/* `side="top"`: o controle fica no rodapé, então o menu abre para cima
            e ainda tem espaço quando a sidebar está cheia. */}
        <DropdownMenuContent side="top" align="start" className="w-56">
          <DropdownMenuLabel>Condomínios</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={user.condominiumId ?? ""}
            onValueChange={(value) => {
              void handleChange(value);
            }}
          >
            {memberships.map((membership) => (
              <DropdownMenuRadioItem
                key={membership.condominiumId}
                value={membership.condominiumId}
                disabled={isSwitching}
              >
                {membership.condominiumName}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>

          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setJoinOpen(true)}>
            <Plus size={16} weight="bold" />
            Adicionar condomínio
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <JoinCondominiumDialog open={joinOpen} onOpenChange={setJoinOpen} />
    </div>
  );
}
