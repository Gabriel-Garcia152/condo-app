"use client";

import { useEffect, useState } from "react";
import { Buildings, Hourglass, Prohibit, WarningCircle } from "@phosphor-icons/react";
import type { ICondominium } from "@condo-app/shared-types";
import { MembershipStatus } from "@condo-app/shared-types";
import { useAuth } from "@/providers/auth-context";
import { getMe } from "@/services/users";
import { getJoinCondominiumErrorMessage } from "@/lib/error-handler";
import { joinCondominium } from "@/services/condominium";
import { CondominiumSearch } from "@/components/condominium/condominium-search";
import { JoinCondominiumDialog } from "@/components/condominium/join-condominium-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/**
 * Tela de bloqueio do painel para quem não tem vínculo aprovado.
 *
 * Só aparece quando o painel decide bloquear (ver `isBlocked` em
 * `dashboard/page.tsx`). O pedido de entrada em **outros** condomínios mora
 * em `JoinCondominiumDialog`, acessível pelo switcher mesmo para quem já está
 * aprovado — ver seção 6.1 do plano.
 */
export function PendingApproval() {
  const { user, updateUser } = useAuth();
  const [selected, setSelected] = useState<ICondominium | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const status = user?.membershipStatus;

  useEffect(() => {
    if (!user || user.membershipStatus === MembershipStatus.APPROVED) return;

    const interval = setInterval(async () => {
      try {
        const fresh = await getMe();
        updateUser({
          condominiumId: fresh.condominiumId,
          membershipStatus: fresh.membershipStatus,
        });
      } catch {
        // transient network/error, retry on next tick
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [user, updateUser]);

  const handleJoin = async () => {
    if (!selected) return;
    setIsJoining(true);
    setError(null);
    try {
      const result = await joinCondominium(selected.id);
      updateUser({ membershipStatus: result.status });
    } catch (err: unknown) {
      setError(getJoinCondominiumErrorMessage(err));
    } finally {
      setIsJoining(false);
    }
  };

  if (status === MembershipStatus.PENDING) {
    return (
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center space-y-3 pb-4">
          <div className="flex size-14 items-center justify-center rounded-full bg-amber-950/50 text-amber-400">
            <Hourglass size={28} weight="duotone" />
          </div>
          <CardTitle className="text-xl font-bold">
            Entrada em análise
          </CardTitle>
          <CardDescription className="text-zinc-400">
            Sua solicitação para entrar no condomínio foi enviada e aguarda
            aprovação do administrador. Assim que for aprovada, você terá acesso
            às funcionalidades. Esta página é atualizada automaticamente.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <JoinCondominiumDialog
            trigger={
              <Button type="button" variant="outline">
                Solicitar entrada em outro condomínio
              </Button>
            }
          />
        </CardContent>
      </Card>
    );
  }

  if (status === MembershipStatus.REJECTED) {
    return (
      <Card className="w-full max-w-md border-red-900/50">
        <CardHeader className="items-center text-center space-y-3 pb-4">
          <div className="flex size-14 items-center justify-center rounded-full bg-red-950/50 text-red-400">
            <Prohibit size={28} weight="duotone" />
          </div>
          <CardTitle className="text-xl font-bold">Entrada recusada</CardTitle>
          <CardDescription className="text-zinc-400">
            Seu pedido de entrada no condomínio foi recusado. Entre em contato
            com o administrador para mais informações ou solicite entrada em
            outro condomínio.
          </CardDescription>
        </CardHeader>
        {/* O texto acima promete solicitar entrada em outro condomínio: o
            botão precisa existir, senão a promessa fica falsa. */}
        <CardContent className="flex justify-center">
          <JoinCondominiumDialog
            trigger={
              <Button type="button" variant="outline">
                Solicitar entrada em outro condomínio
              </Button>
            }
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-2 text-center pb-4">
        <CardTitle className="text-xl font-bold">
          Bem-vindo ao Condo Garcia
        </CardTitle>
        <CardDescription className="text-zinc-400">
          Para acessar as funcionalidades, busque e selecione o seu condomínio.
          Sua entrada ficará pendente de aprovação do administrador.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <CondominiumSearch onSelect={setSelected} />

        {selected && (
          <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-blue-950/50 text-blue-400 shrink-0">
              <Buildings size={18} weight="duotone" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{selected.name}</p>
              <p className="truncate text-xs text-zinc-400">
                {selected.address}
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl bg-red-950/30 p-4 text-sm text-red-400 border border-red-900/30">
            <WarningCircle size={20} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Button
          type="button"
          className="w-full"
          onClick={handleJoin}
          isLoading={isJoining}
          disabled={!selected}
        >
          Solicitar entrada
        </Button>
      </CardContent>
    </Card>
  );
}
