"use client";

import Link from "next/link";
import { Building, ClipboardText, Plus, User as UserIcon } from "@phosphor-icons/react";
import { useAuth } from "@/providers/auth-context";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PendingApproval } from "@/components/condominium/pending-approval";
import { UserRole, MembershipStatus } from "@condo-app/shared-types";

export default function DashboardPage() {
  const { user } = useAuth();

  const isBlocked =
    user?.role === UserRole.RESIDENT &&
    (!user.condominiumId ||
      user.membershipStatus === MembershipStatus.PENDING ||
      user.membershipStatus === MembershipStatus.REJECTED);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Painel</h1>
        {user && (
          <p className="mt-1 text-sm text-muted-foreground">
            Bem-vindo, {user.name}
          </p>
        )}
      </div>

      {isBlocked ? (
        <div className="flex justify-center py-8">
          <PendingApproval />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href="/dashboard/requests" className="group">
            <Card className="h-full transition-colors hover:border-zinc-700 group-hover:border-zinc-700">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                    <ClipboardText size={22} weight="duotone" />
                  </div>
                  <CardTitle className="text-base">Solicitações</CardTitle>
                </div>
                <CardDescription>
                  Visualize e gerencie as solicitações de manutenção do seu
                  condomínio
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>

          <Link href="/dashboard/requests/new" className="group">
            <Card className="h-full transition-colors hover:border-zinc-700 group-hover:border-zinc-700">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400">
                    <Plus size={22} weight="duotone" />
                  </div>
                  <CardTitle className="text-base">Nova Solicitação</CardTitle>
                </div>
                <CardDescription>
                  Abra uma nova solicitação de manutenção para o seu condomínio
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                  <Building size={22} weight="duotone" />
                </div>
                <CardTitle className="text-base">Condomínio</CardTitle>
              </div>
              <CardDescription>
                acesso às funcionalidades do seu condomínio cadastrado
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/profile">
                <Button variant="outline" size="sm">
                  <UserIcon size={16} />
                  Ver meu perfil
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}