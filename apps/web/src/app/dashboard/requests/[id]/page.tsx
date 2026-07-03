"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import type { IRequest } from "@condo-app/shared-types";
import { UserRole } from "@condo-app/shared-types";
import { getRequest, deleteRequest } from "@/services/requests";
import { useAuth } from "@/providers/auth-context";
import { RequestDetail } from "@/components/requests/request-detail";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { WarningCircle, Trash } from "@phosphor-icons/react";

export default function RequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [request, setRequest] = useState<IRequest | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsLoading(true);
    setError(null);

    getRequest(id)
      .then(setRequest)
      .catch(() => setError("Solicitação não encontrada."))
      .finally(() => setIsLoading(false));
  }, [id, refreshTrigger]);

  const handleStatusChange = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!id) return;
    setIsDeleting(true);
    try {
      await deleteRequest(id);
      router.push("/dashboard/requests");
    } catch {
      setError("Erro ao excluir solicitação. Tente novamente.");
      setShowDeleteDialog(false);
      setIsDeleting(false);
    }
  }, [id, router]);

  const canDelete =
    user?.role === UserRole.ADMIN || user?.role === UserRole.SYNDIC;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50 p-4 sm:p-6 lg:p-8">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-center py-20">
            <div className="flex items-center gap-3 text-zinc-500">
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
        </div>
      </div>
    );
  }

  if (error && !request) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50 p-4 sm:p-6 lg:p-8">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
            <WarningCircle size={20} className="shrink-0" />
            <span>{error ?? "Solicitação não encontrada."}</span>
          </div>
        </div>
      </div>
    );
  }

  if (!request) return null;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-3xl mx-auto">
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
            <WarningCircle size={20} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <RequestDetail
          request={request}
          userRole={user?.role ?? ""}
          onStatusChange={handleStatusChange}
        />

        {canDelete && (
          <Dialog
            open={showDeleteDialog}
            onOpenChange={setShowDeleteDialog}
          >
            <DialogTrigger asChild>
              <div className="flex justify-end mt-6">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  <Trash size={14} />
                  Excluir Solicitação
                </Button>
              </div>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Excluir Solicitação</DialogTitle>
                <DialogDescription>
                  Tem certeza que deseja excluir esta solicitação? Esta ação não
                  pode ser desfeita.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDeleteDialog(false)}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  className="bg-red-600 hover:bg-red-700 text-white"
                  isLoading={isDeleting}
                  onClick={handleDelete}
                >
                  <Trash size={14} />
                  Excluir
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}
