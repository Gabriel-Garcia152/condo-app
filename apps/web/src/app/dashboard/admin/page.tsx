"use client";

import { WarningCircle } from "@phosphor-icons/react";
import {
  GlobalRole,
} from "@condo-app/shared-types";
import { useAuth } from "@/providers/auth-context";
import { AdminDashboard } from "@/components/admin/admin-dashboard";

export default function AdminPage() {
  const { user } = useAuth();

  if (!user) return null;

  if (user.role !== GlobalRole.PLATFORM_ADMIN) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
          <WarningCircle size={24} />
        </span>
        <h1 className="text-lg font-bold">Acesso restrito</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Apenas administradores do sistema podem acessar essa área.
        </p>
      </div>
    );
  }

  return <AdminDashboard currentUserId={user.id} />;
}