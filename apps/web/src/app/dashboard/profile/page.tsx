"use client";

import { useState } from "react";
import { GlobalRole } from "@condo-app/shared-types";
import { useAuth } from "@/providers/auth-context";
import { updateMe } from "@/services/users";
import { AvatarUpload } from "@/components/auth/avatar-upload";
import { getAreaLabel } from "@/lib/service-area";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Buildings,
  Check,
  Phone,
  Star,
  WarningCircle,
} from "@phosphor-icons/react";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  SYNDIC: "Síndico",
  RESIDENT: "Morador",
  WORKER: "Prestador",
};

export default function ProfilePage() {
  const { user, updateUser } = useAuth();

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
    <div>
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-xl sm:text-2xl font-bold">Meu Perfil</h1>
      </div>

      <div className="grid gap-6 md:grid-cols-5">
        <Card className="md:col-span-2 h-fit">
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

        <Card className="md:col-span-3">
          <CardHeader>
            <CardTitle>Informações</CardTitle>
            <CardDescription>Dados básicos da sua conta</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="name"
                className="text-xs font-medium text-muted-foreground"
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
              <label className="text-xs font-medium text-muted-foreground">
                E-mail
              </label>
              <Input value={user.email} disabled className="opacity-60" />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">
                Perfil
              </label>
              <Input
                value={ROLE_LABELS[user.role] ?? user.role}
                disabled
                className="opacity-60"
              />
            </div>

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
          </CardContent>
        </Card>

        {user.role === GlobalRole.WORKER && (
          <Card className="md:col-span-5">
            <CardHeader>
              <CardTitle>Dados do prestador</CardTitle>
              <CardDescription>
                Como o seu perfil aparece para quem avalia as suas propostas
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                  <Star size={20} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">
                    Avaliação
                  </p>
                  {user.ratingCount != null && user.ratingCount > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <span className="flex gap-0.5 text-amber-500">
                        {[1, 2, 3, 4, 5].map((value) => (
                          <Star
                            key={value}
                            size={14}
                            weight={
                              value <= Math.round(user.ratingAvg ?? 0)
                                ? "fill"
                                : "regular"
                            }
                          />
                        ))}
                      </span>
                      <span className="text-sm font-semibold">
                        {(user.ratingAvg ?? 0).toFixed(1)}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({user.ratingCount}{" "}
                          {user.ratingCount > 1 ? "avaliações" : "avaliação"})
                        </span>
                      </span>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Sem avaliações ainda
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                  <Buildings size={20} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">
                    Empresa
                  </p>
                  <p className="truncate text-sm font-medium">
                    {user.companyName ?? "—"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                  <WarningCircle size={20} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">
                    Área de atuação
                  </p>
                  <p className="text-sm font-medium">
                    {user.trade ? getAreaLabel(user.trade) : "—"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                  <Phone size={20} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">
                    Telefone
                  </p>
                  <p className="text-sm font-medium">{user.phone ?? "—"}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}