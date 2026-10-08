"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Buildings,
  Check,
  Plus,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  CondominiumRole,
  GlobalRole,
  type ICondominium,
  type ICompany,
  type IUser,
  type IUserMembershipSummary,
  type ServiceArea,
} from "@condo-app/shared-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/error-handler";
import {
  CONDOMINIUM_ROLE_LABELS,
  getUserLinks,
  type GlobalScope,
} from "@/lib/admin-users";
import { addUserMembership, removeUserMembership } from "@/services/users";
import { updateUser } from "@/services/users";
import { searchCondominiums } from "@/services/condominium";
import { listCompanies } from "@/services/companies";
import { AREA_OPTIONS } from "@/lib/service-area";

const NO_CONDOMINIUM = "__none";
const NO_WORKER_VALUE = "__none";

const GLOBAL_OPTIONS: { value: GlobalScope; label: string; hint: string }[] = [
  {
    value: "NONE",
    label: "Usuário Comum",
    hint: "Sem cargo global. O que a pessoa enxerga depende só dos vínculos abaixo.",
  },
  {
    value: "PLATFORM_ADMIN",
    label: "Administrador",
    hint: "Acesso total ao sistema, inclusive à aba de administração. Não pertence a condomínio.",
  },
  {
    value: "WORKER",
    label: "Prestador",
    hint: "Atende vários condomínios pela empresa. Não pertence a condomínio.",
  },
];

interface UserPermissionsDialogProps {
  user: IUser;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Recebe o usuário já atualizado, para a tabela recarregar a linha. */
  onSaved: (user: IUser) => void;
  /**
   * Mudança sem corpo de resposta (o DELETE devolve 204): a tabela precisa
   * recarregar para refletir a migração de escopo que o backend aplicou.
   */
  onChanged: () => void;
}

const scopeOf = (user: IUser): GlobalScope =>
  user.platformRole === GlobalRole.PLATFORM_ADMIN
    ? "PLATFORM_ADMIN"
    : user.platformRole === GlobalRole.WORKER
      ? "WORKER"
      : "NONE";

/**
 * Permissões e vínculos de um usuário.
 *
 * Substitui o `Select` de cargo que ficava dentro da tabela. A tabela lia
 * "cargo" como se fosse uma coluna única, mas depois da divisão do enum um
 * usuário tem duas coisas ao mesmo tempo: um privilégio global e um cargo local
 * por condomínio, em quantos condomínios quiser. Editar as duas coisas em um
 * `Select` só não cabia — por isso o modal, com uma seção para cada escopo.
 *
 * O formulário é um componente separado montado só quando o modal está aberto,
 * com `key` no id do usuário. Assim o rascunho nasce do `user` certo sem
 * nenhum efeito que reescreva estado a cada save da própria tabela, e trocar de
 * usuário reabre limpo sem eu precisar lembrar de limpar seis `useState`.
 */
export function UserPermissionsDialog({
  user,
  open,
  onOpenChange,
  onSaved,
  onChanged,
}: UserPermissionsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {open ? (
          <PermissionsForm
            key={user.id}
            user={user}
            onSaved={onSaved}
            onChanged={onChanged}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PermissionsForm({
  user,
  onSaved,
  onChanged,
}: {
  user: IUser;
  onSaved: (user: IUser) => void;
  onChanged: () => void;
}) {
  const [scope, setScope] = useState<GlobalScope>(() => scopeOf(user));
  const [links, setLinks] = useState<IUserMembershipSummary[]>(() =>
    getUserLinks(user)
  );
  const [condominiums, setCondominiums] = useState<ICondominium[]>([]);
  const [newCondominiumId, setNewCondominiumId] = useState<string>(NO_CONDOMINIUM);
  const [newRole, setNewRole] = useState<CondominiumRole>(CondominiumRole.RESIDENT);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Dados do prestador (revisão 4.1): empresa + área + telefone são exigidos
  // pelo backend para (re)tornar alguém WORKER num único PATCH.
  const initialScope = scopeOf(user);
  const [companies, setCompanies] = useState<ICompany[]>([]);
  const [companyId, setCompanyId] = useState<string>(
    user.companyId ?? NO_WORKER_VALUE
  );
  const [trade, setTrade] = useState<string>(user.trade ?? NO_WORKER_VALUE);
  const [phone, setPhone] = useState<string>(user.phone ?? "");

  useEffect(() => {
    let cancelled = false;
    searchCondominiums("")
      .then((list) => {
        if (!cancelled) setCondominiums(list);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Não foi possível carregar a lista de condomínios.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    listCompanies()
      .then((list) => {
        if (!cancelled) setCompanies(list);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Não foi possível carregar a lista de empresas.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableToAdd = useMemo(
    () =>
      condominiums.filter(
        (condo) => !links.some((l) => l.condominiumId === condo.id)
      ),
    [condominiums, links]
  );

  /** Executa uma mutação, serializando as chamadas. Devolve se deu certo. */
  const run = async (
    key: string,
    action: () => Promise<string>
  ): Promise<boolean> => {
    if (busyKey) return false;
    setBusyKey(key);
    setError(null);
    setSuccess(null);
    try {
      setSuccess(await action());
      return true;
    } catch (err: unknown) {
      setError(getErrorMessage(err, MEMBERSHIP_MESSAGES));
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const handleScopeChange = async (next: GlobalScope) => {
    if (next === scope) return;
    const previous = scope;
    // O botão troca de estado na hora, mas se a chamada falhar volta atrás:
    // sem isso a tela afirmaria um cargo que o banco não aceitou.
    setScope(next);

    if (next === "WORKER") {
      // Tornar alguém prestador exige `companyId` + `trade` + `phone` no mesmo
      // PATCH (revisão 4.1). O botão acima só troca a seleção; o vínculo é
      // concluído na seção "Dados do prestador" com o payload completo.
      setError(null);
      setSuccess(null);
      return;
    }

    const ok = await run(`scope:${next}`, async () => {
      const platformRole =
        next === "PLATFORM_ADMIN" ? GlobalRole.PLATFORM_ADMIN : null;
      const updated = await updateUser(user.id, { platformRole });
      onSaved(updated);
      return `Cargo global alterado para ${GLOBAL_OPTIONS.find((o) => o.value === next)?.label}.`;
    });
    if (!ok) setScope(previous);
  };

  const hasWorkerData =
    companyId !== NO_WORKER_VALUE &&
    trade !== NO_WORKER_VALUE &&
    phone.trim().length > 0;

  const handleWorkerSave = async () => {
    if (!hasWorkerData) {
      setError("Preencha empresa, área e telefone do prestador.");
      return;
    }
    const ok = await run("worker", async () => {
      const updated = await updateUser(user.id, {
        companyId,
        trade: trade as ServiceArea,
        phone: phone.trim(),
        // Cargo pendente (NONE → WORKER) é promovido aqui, junto do vínculo.
        ...(initialScope !== "WORKER"
          ? { platformRole: GlobalRole.WORKER }
          : {}),
      });
      onSaved(updated);
      setCompanyId(updated.companyId ?? NO_WORKER_VALUE);
      setTrade(updated.trade ?? NO_WORKER_VALUE);
      setPhone(updated.phone ?? "");
      return initialScope === "WORKER"
        ? "Dados do prestador salvos."
        : "Prestador criado com vínculo de empresa.";
    });
    // Cargo não confirmou: devolve a seleção para o estado real do backend.
    if (!ok) setScope(initialScope);
  };

  const handleRoleChange = async (condominiumId: string, role: CondominiumRole) => {
    await run(`role:${condominiumId}`, async () => {
      const updated = await addUserMembership(user.id, { condominiumId, role });
      onSaved(updated);
      return `Cargo em ${links.find((l) => l.condominiumId === condominiumId)?.condominiumName} alterado.`;
    });
  };

  const handleAdd = async () => {
    if (newCondominiumId === NO_CONDOMINIUM) return;
    const condominiumId = newCondominiumId;
    await run(`add:${condominiumId}`, async () => {
      const updated = await addUserMembership(user.id, {
        condominiumId,
        role: newRole,
      });
      onSaved(updated);
      setLinks(getUserLinks(updated));
      setNewCondominiumId(NO_CONDOMINIUM);
      return `Vínculo adicionado.`;
    });
  };

  const handleRemove = async (link: IUserMembershipSummary) => {
    const ok = await run(`remove:${link.condominiumId}`, async () => {
      await removeUserMembership(user.id, link.condominiumId);
      setLinks((prev) => prev.filter((l) => l.condominiumId !== link.condominiumId));
      return `Vínculo com ${link.condominiumName} removido.`;
    });
    if (ok) onChanged();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Permissões e vínculos</DialogTitle>
        <DialogDescription>
          {user.name} · {user.email}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-6">
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold">Permissão global</h3>
            <p className="text-xs text-muted-foreground">
              Vale em todo o sistema, acima de qualquer condomínio.
            </p>
          </div>

            <div className="space-y-2">
              {GLOBAL_OPTIONS.map((option) => {
                const selected = scope === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      if (!selected) void handleScopeChange(option.value);
                    }}
                    disabled={busyKey === `scope:${option.value}`}
                    className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors disabled:opacity-60 ${
                      selected
                        ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40"
                        : "border-border hover:bg-accent"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? "border-blue-500 bg-blue-500 text-white"
                          : "border-muted-foreground/40"
                      }`}
                    >
                      {selected ? <Check size={11} weight="bold" /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        {option.label}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {option.hint}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {scope === "WORKER" && (
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Dados do prestador</h3>
                <p className="text-xs text-muted-foreground">
                  Empresa, área e telefone. Todos são obrigatórios para o cargo
                  de prestador (revisão 4.1).
                </p>
              </div>

              {initialScope !== "WORKER" && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/30 dark:bg-amber-950/30 dark:text-amber-400">
                  O cargo ainda não foi salvo: conclua com o botão abaixo para
                  tornar o usuário prestador.
                </p>
              )}

              <Select
                value={companyId}
                onValueChange={setCompanyId}
                disabled={busyKey !== null}
              >
                <SelectTrigger aria-label="Empresa do prestador">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_WORKER_VALUE} className="text-muted-foreground">
                    Selecione a empresa
                  </SelectItem>
                  {companies.map((company) => (
                    <SelectItem key={company.id} value={company.id}>
                      {company.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={trade}
                onValueChange={setTrade}
                disabled={busyKey !== null}
              >
                <SelectTrigger aria-label="Área de atuação do prestador">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_WORKER_VALUE} className="text-muted-foreground">
                    Selecione a área
                  </SelectItem>
                  {AREA_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Input
                label="Telefone"
                type="tel"
                placeholder="(11) 99999-0000"
                disabled={busyKey !== null}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />

              <Button
                type="button"
                onClick={() => void handleWorkerSave()}
                isLoading={busyKey === "worker"}
                disabled={busyKey !== null && busyKey !== "worker"}
              >
                {initialScope === "WORKER"
                  ? "Salvar dados do prestador"
                  : "Salvar e tornar prestador"}
              </Button>
            </section>
          )}

          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Vínculos de condomínio</h3>
              <p className="text-xs text-muted-foreground">
                O cargo local vale só naquele condomínio. Uma pessoa pode ter
                vários.
              </p>
            </div>

            {links.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                Nenhum vínculo. Com cargo global, a pessoa entra mesmo assim.
              </p>
            ) : (
              <ul className="space-y-2">
                {links.map((link) => (
                  <li
                    key={link.condominiumId}
                    className="flex items-center gap-3 rounded-lg border border-border p-2.5"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                      <Buildings size={16} weight="duotone" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {link.condominiumName}
                      </p>
                      {link.status !== "APPROVED" ? (
                        <p className="text-xs text-amber-600 dark:text-amber-400">
                          {link.status === "PENDING"
                            ? "Aguardando aprovação"
                            : "Vínculo recusado"}
                        </p>
                      ) : null}
                    </div>

                    <Select
                      value={link.role}
                      onValueChange={(value) => {
                        void handleRoleChange(
                          link.condominiumId,
                          value as CondominiumRole
                        );
                      }}
                      disabled={busyKey !== null}
                    >
                      <SelectTrigger size="sm" className="w-32 shrink-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={CondominiumRole.SYNDIC}>
                          {CONDOMINIUM_ROLE_LABELS.SYNDIC}
                        </SelectItem>
                        <SelectItem value={CondominiumRole.RESIDENT}>
                          {CONDOMINIUM_ROLE_LABELS.RESIDENT}
                        </SelectItem>
                      </SelectContent>
                    </Select>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleRemove(link)}
                      disabled={busyKey !== null}
                      aria-label={`Remover vínculo com ${link.condominiumName}`}
                      className="shrink-0 text-zinc-400 hover:text-red-400 hover:bg-red-500/10"
                    >
                      <Trash size={16} />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
              <Label className="text-xs">Adicionar vínculo</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select
                  value={newCondominiumId}
                  onValueChange={setNewCondominiumId}
                  disabled={availableToAdd.length === 0}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue
                      placeholder={
                        availableToAdd.length === 0
                          ? "Todos os condomínios já estão vinculados"
                          : "Selecione o condomínio"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {availableToAdd.map((condo) => (
                      <SelectItem key={condo.id} value={condo.id}>
                        {condo.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={newRole}
                  onValueChange={(value) =>
                    setNewRole(value as CondominiumRole)
                  }
                  disabled={availableToAdd.length === 0}
                >
                  <SelectTrigger className="sm:w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={CondominiumRole.SYNDIC}>
                      {CONDOMINIUM_ROLE_LABELS.SYNDIC}
                    </SelectItem>
                    <SelectItem value={CondominiumRole.RESIDENT}>
                      {CONDOMINIUM_ROLE_LABELS.RESIDENT}
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  onClick={() => void handleAdd()}
                  isLoading={busyKey?.startsWith("add:") ?? false}
                  disabled={newCondominiumId === NO_CONDOMINIUM}
                  className="shrink-0"
                >
                  <Plus size={16} weight="bold" />
                  Adicionar
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                O vínculo entra como aprovado: quem autoriza aqui é o
                administrador, não o condomínio.
              </p>
            </div>
          </section>

          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
              <WarningCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-800 border border-green-100 dark:bg-green-950/30 dark:border-green-900/30 dark:text-green-400">
              <Check size={16} className="shrink-0" />
              <span>{success}</span>
            </div>
          )}
      </div>
    </>
  );
}

const MEMBERSHIP_MESSAGES: Record<number, string> = {
  400: "Não foi possível salvar: verifique os dados.",
  403: "Você não tem permissão para alterar este usuário.",
  404: "O condomínio selecionado não existe mais.",
};
