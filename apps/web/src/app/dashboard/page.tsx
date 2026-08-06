"use client";

import { useAuth } from "@/providers/auth-context";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Users, List, SignOut, User } from "@phosphor-icons/react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PendingApproval } from "@/components/condominium/pending-approval";
import { UserRole, MembershipStatus } from "@condo-app/shared-types";

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const isBlocked =
    user?.role === UserRole.RESIDENT &&
    (!user.condominiumId ||
      user.membershipStatus === MembershipStatus.PENDING ||
      user.membershipStatus === MembershipStatus.REJECTED);

  const canManageMembers =
    user?.role === UserRole.SYNDIC || user?.role === UserRole.ADMIN;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className="flex items-center justify-between mb-8 sm:mb-12">
          <div className="min-w-0 flex-1 mr-4">
            <h1 className="text-xl sm:text-2xl font-bold truncate">Painel</h1>
            {user && (
              <p className="text-sm text-zinc-500 mt-1 truncate">
                Bem-vindo, {user.name}
              </p>
            )}
          </div>
          <Link href="/dashboard/profile" className="shrink-0">
            <div className="size-9 rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden">
              {user?.avatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="size-full object-cover"
                />
              ) : (
                <User size={18} className="text-zinc-400" />
              )}
            </div>
          </Link>
          <Button variant="ghost" onClick={handleLogout} className="shrink-0">
            <SignOut size={18} />
            <span className="hidden sm:inline">Sair</span>
          </Button>
        </div>

        {isBlocked ? (
          <div className="flex justify-center py-8">
            <PendingApproval />
          </div>
        ) : (
        <div className="grid gap-3 sm:gap-4">
          <Link href="/dashboard/requests">
            <Card className="hover:border-zinc-700 transition-colors cursor-pointer h-full">
              <CardHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 shrink-0">
                    <List size={22} weight="duotone" />
                  </div>
                  <CardTitle className="text-base sm:text-lg">Solicitações</CardTitle>
                </div>
                <CardDescription>
                  Visualize e gerencie as solicitações de manutenção do seu condomínio
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>

          {canManageMembers && (
            <Link href="/dashboard/moradores">
              <Card className="hover:border-zinc-700 transition-colors cursor-pointer h-full">
                <CardHeader>
                  <div className="flex items-center gap-3 mb-2">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 shrink-0">
                      <Users size={22} weight="duotone" />
                    </div>
                    <CardTitle className="text-base sm:text-lg">Moradores</CardTitle>
                  </div>
                  <CardDescription>
                    Aprove, recuse ou revogue o acesso de moradores e candidatos
                  </CardDescription>
                </CardHeader>
              </Card>
            </Link>
          )}

          <Link href="/dashboard/profile">
            <Card className="hover:border-zinc-700 transition-colors cursor-pointer h-full">
              <CardHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400 shrink-0">
                    <User size={22} weight="duotone" />
                  </div>
                  <CardTitle className="text-base sm:text-lg">Meu Perfil</CardTitle>
                </div>
                <CardDescription>
                  Visualize e edite suas informações pessoais e avatar
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        </div>
        )}
      </div>
    </div>
  );
}
