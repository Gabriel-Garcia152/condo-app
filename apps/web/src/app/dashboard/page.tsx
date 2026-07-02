"use client";

import { useAuth } from "@/providers/auth-context";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { List, SignOut } from "@phosphor-icons/react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="max-w-4xl mx-auto p-8">
        <div className="flex items-center justify-between mb-12">
          <div>
            <h1 className="text-2xl font-bold">Painel</h1>
            {user && (
              <p className="text-sm text-zinc-500 mt-1">
                Bem-vindo, {user.name}
              </p>
            )}
          </div>
          <Button variant="ghost" onClick={handleLogout}>
            <SignOut size={18} />
            Sair
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Link href="/dashboard/requests">
            <Card className="hover:border-zinc-700 transition-colors cursor-pointer h-full">
              <CardHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                    <List size={22} weight="duotone" />
                  </div>
                  <CardTitle className="text-lg">Solicitações</CardTitle>
                </div>
                <CardDescription>
                  Visualize e gerencie as solicitações de manutenção do seu condomínio
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
