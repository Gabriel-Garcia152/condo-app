"use client";

import { useState } from "react";
import { useAuth } from "@/providers/auth-context";
import { useRouter } from "next/navigation";
import { updateMe } from "@/services/users";
import { AvatarUpload } from "@/components/auth/avatar-upload";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { ArrowLeft, Check, WarningCircle } from "@phosphor-icons/react";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  SYNDIC: "Síndico",
  RESIDENT: "Morador",
  WORKER: "Prestador",
};

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const router = useRouter();

  const [name, setName] = useState(user?.name ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return null;
  }

  const hasNameChanged = name.trim() !== user.name && name.trim().length >= 2;

  const handleSave = async () => {
    if (!hasNameChanged) return;

    setIsSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const updated = await updateMe({ name: name.trim() });
      updateUser(updated);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch {
      setError("Erro ao salvar. Tente novamente.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarUpdated = (avatarUrl: string) => {
    updateUser({ avatarUrl });
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      <div className="max-w-2xl mx-auto p-4 sm:p-6 lg:p-8">
        <div className="flex items-center gap-3 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push("/dashboard")}
          >
            <ArrowLeft size={18} />
          </Button>
          <h1 className="text-xl sm:text-2xl font-bold">Meu Perfil</h1>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Foto</CardTitle>
              <CardDescription>
                Clique na imagem para alterar o avatar
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AvatarUpload
                currentAvatarUrl={user.avatarUrl}
                onAvatarUpdated={handleAvatarUpdated}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Informações</CardTitle>
              <CardDescription>
                Dados básicos da sua conta
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="name"
                  className="text-xs font-medium text-zinc-400"
                >
                  Nome
                </label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-zinc-400">
                  E-mail
                </label>
                <Input value={user.email} disabled className="opacity-60" />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-zinc-400">
                  Perfil
                </label>
                <Input
                  value={ROLE_LABELS[user.role] ?? user.role}
                  disabled
                  className="opacity-60"
                />
              </div>
            </CardContent>
          </Card>

          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
              <WarningCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 rounded-xl bg-green-50 p-3 text-sm text-green-800 border border-green-100 dark:bg-green-950/30 dark:border-green-900/30 dark:text-green-400">
              <Check size={16} className="shrink-0" />
              <span>Perfil atualizado com sucesso.</span>
            </div>
          )}

          <Button
            onClick={handleSave}
            disabled={!hasNameChanged}
            isLoading={isSaving}
            className="w-full"
          >
            Salvar alterações
          </Button>
        </div>
      </div>
    </div>
  );
}
