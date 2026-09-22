"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Buildings,
  UserGear,
  SignIn,
  MagnifyingGlass,
  WarningCircle,
  Check,
  X,
  Plus,
} from "@phosphor-icons/react";
import { MembershipStatus, UserRole } from "@condo-app/shared-types";
import type {
  ICondominium,
  IUser,
  IUserProspect,
} from "@condo-app/shared-types";
import { createCondominium, searchCondominiums } from "@/services/condominium";
import {
  listProspects,
  listUsers,
  updateUser,
  updateUserAccess,
} from "@/services/users";
import {
  getErrorMessage,
  getUpdateAccessErrorMessage,
} from "@/lib/error-handler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.RESIDENT]: "Morador",
  [UserRole.SYNDIC]: "Síndico",
  [UserRole.ADMIN]: "Admin",
  [UserRole.WORKER]: "Prestador",
};

const ROLE_ORDER: UserRole[] = [
  UserRole.ADMIN,
  UserRole.SYNDIC,
  UserRole.RESIDENT,
  UserRole.WORKER,
];

const ALL = "__all";

const CREATE_CONDOMINIUM_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  409: "Já existe um condomínio com este CNPJ.",
};

const UPDATE_USER_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  403: "Você não tem permissão para alterar este usuário.",
};

type Tab = "condominiums" | "entradas" | "users";

export function AdminDashboard({ currentUserId }: { currentUserId: string }) {
  const [tab, setTab] = useState<Tab>("condominiums");

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl sm:text-2xl font-bold">Administração</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cadastre condomínios e gerencie os cargos dos usuários do sistema.
        </p>
      </div>

      <div className="mb-6 flex items-center gap-2">
        <button
          onClick={() => setTab("condominiums")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            tab === "condominiums"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          }`}
        >
          <Buildings size={18} />
          Condomínios
        </button>
        <button
          onClick={() => setTab("entradas")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            tab === "entradas"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          }`}
        >
          <SignIn size={18} />
          Entradas
        </button>
        <button
          onClick={() => setTab("users")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            tab === "users"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          }`}
        >
          <UserGear size={18} />
          Usuários
        </button>
      </div>

      {tab === "condominiums" ? (
        <CondominiumsTab />
      ) : tab === "entradas" ? (
        <ProspectsTab />
      ) : (
        <UsersTab currentUserId={currentUserId} />
      )}
    </div>
  );
}

/* ------------------------------ Condomínios ------------------------------ */

function formatCnpj(digits: string): string {
  const d = digits.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(
    8,
    12
  )}-${d.slice(12)}`;
}

function CondominiumsTab() {
  const [condominiums, setCondominiums] = useState<ICondominium[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [name, setName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [address, setAddress] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    cnpj?: string;
    address?: string;
  }>({});
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadCondominiums = useCallback(async () => {
    setIsLoadingList(true);
    setListError(null);
    try {
      setCondominiums(await searchCondominiums(search.trim()));
    } catch {
      setListError("Erro ao carregar condomínios. Tente novamente.");
    } finally {
      setIsLoadingList(false);
    }
  }, [search]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCondominiums();
  }, [loadCondominiums]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccess(null);

    const errors: typeof fieldErrors = {};
    if (name.trim().length < 3) errors.name = "Informe o nome do condomínio.";
    if (cnpj.replace(/\D/g, "").length !== 14)
      errors.cnpj = "CNPJ deve ter 14 dígitos.";
    if (!address.trim()) errors.address = "Informe o endereço.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsCreating(true);
    try {
      await createCondominium({
        name: name.trim(),
        cnpj: cnpj.replace(/\D/g, ""),
        address: address.trim(),
      });
      setSuccess("Condomínio cadastrado com sucesso.");
      setName("");
      setCnpj("");
      setAddress("");
      await loadCondominiums();
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, CREATE_CONDOMINIUM_MESSAGES));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Cadastrar condomínio</CardTitle>
          <CardDescription>
            O novo condomínio fica disponível para busca e os moradores podem
            solicitar entrada.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Nome"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name)
                  setFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Ex.: Condomínio Jardim das Flores"
              error={fieldErrors.name}
            />

            <Input
              label="CNPJ"
              value={cnpj}
              onChange={(e) => {
                setCnpj(formatCnpj(e.target.value));
                if (fieldErrors.cnpj)
                  setFieldErrors((prev) => ({ ...prev, cnpj: undefined }));
              }}
              placeholder="00.000.000/0000-00"
              inputMode="numeric"
              error={fieldErrors.cnpj}
            />

            <Input
              label="Endereço"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                if (fieldErrors.address)
                  setFieldErrors((prev) => ({ ...prev, address: undefined }));
              }}
              placeholder="Rua, número, bairro, cidade"
              error={fieldErrors.address}
            />

            {formError && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
                <WarningCircle size={16} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {success && (
              <div className="flex items-center gap-2 rounded-xl bg-green-50 p-3 text-sm text-green-800 border border-green-100 dark:bg-green-950/30 dark:border-green-900/30 dark:text-green-400">
                <Check size={16} className="shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <Button type="submit" isLoading={isCreating} className="w-full">
              <Plus size={16} weight="bold" />
              Cadastrar condomínio
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Condomínios cadastrados</CardTitle>
          <CardDescription>
            {condominiums.length} condomínio(s) no sistema
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <MagnifyingGlass
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome ou endereço..."
              className="pl-9"
            />
          </div>

          {isLoadingList && (
            <p className="text-sm text-muted-foreground text-center py-6">
              Carregando...
            </p>
          )}

          {listError && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
              <WarningCircle size={16} className="shrink-0" />
              <span>{listError}</span>
            </div>
          )}

          {!isLoadingList && !listError && condominiums.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-6">
              {search.trim()
                ? "Nenhum condomínio encontrado com essa busca."
                : "Nenhum condomínio cadastrado ainda."}
            </p>
          )}

          {!isLoadingList &&
            condominiums.map((condo) => (
              <div
                key={condo.id}
                className="flex items-start gap-3 rounded-xl border border-border p-3"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                  <Buildings size={18} weight="duotone" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{condo.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {condo.address}
                  </p>
                </div>
              </div>
            ))}
        </CardContent>
      </Card>
    </div>
  );
}

function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

/* -------------------------------- Entradas -------------------------------- */

function ProspectsTab() {
  const [prospects, setProspects] = useState<IUserProspect[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionUserId, setActionUserId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchProspects = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setProspects(await listProspects());
    } catch {
      setError("Erro ao carregar as solicitações. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchProspects();
  }, [fetchProspects]);

  const handleAction = async (
    prospect: IUserProspect,
    status: MembershipStatus
  ) => {
    if (actionUserId) return;
    setActionUserId(prospect.userId);
    setActionError(null);
    try {
      await updateUserAccess(prospect.userId, {
        status,
        condominiumId: prospect.condominiumId,
      });
      setProspects((prev) =>
        prev.filter(
          (p) =>
            p.userId !== prospect.userId ||
            p.condominiumId !== prospect.condominiumId
        )
      );
    } catch (err: unknown) {
      setActionError(getUpdateAccessErrorMessage(err));
    } finally {
      setActionUserId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-900 border border-blue-100 dark:bg-blue-950/30 dark:border-blue-900/30 dark:text-blue-400">
        <SignIn size={16} className="shrink-0" />
        <span>
          Moradores que solicitaram entrada em um condomínio e aguardam
          aprovação.
        </span>
      </div>

      {actionError && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={16} className="shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      ) : prospects.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-20">
          Nenhuma solicitação de entrada pendente no momento.
        </p>
      ) : (
        <div className="rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Morador</TableHead>
                <TableHead>Condomínio</TableHead>
                <TableHead>Solicitado em</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {prospects.map((prospect) => (
                <TableRow key={`${prospect.userId}-${prospect.condominiumId}`}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarFallback>
                          {prospect.name
                            .split(" ")
                            .map((part) => part[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {prospect.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {prospect.email}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm">{prospect.condominiumName}</span>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(prospect.requestedAt)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          handleAction(
                            prospect,
                            MembershipStatus.APPROVED
                          )
                        }
                        isLoading={actionUserId === prospect.userId}
                      >
                        <Check size={16} weight="bold" />
                        <span className="hidden lg:inline">Aprovar</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleAction(
                            prospect,
                            MembershipStatus.REJECTED
                          )
                        }
                        isLoading={actionUserId === prospect.userId}
                      >
                        <X size={16} weight="bold" />
                        <span className="hidden lg:inline">Recusar</span>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

/* --------------------------------- Usuários -------------------------------- */

function UsersTab({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<IUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string>(ALL);
  const [search, setSearch] = useState("");
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params =
        roleFilter !== ALL ? { role: roleFilter as UserRole } : undefined;
      setUsers(await listUsers(params));
    } catch {
      setError("Erro ao carregar usuários. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, [roleFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchUsers();
  }, [fetchUsers]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter((u) =>
      `${u.name} ${u.email}`.toLowerCase().includes(term)
    );
  }, [users, search]);

  const handleRoleChange = async (user: IUser, role: UserRole) => {
    if (role === user.role || savingUserId) return;
    setSavingUserId(user.id);
    setActionError(null);
    try {
      const updated = await updateUser(user.id, { role });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, UPDATE_USER_MESSAGES));
    } finally {
      setSavingUserId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 basis-52">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou e-mail..."
            className="pl-9"
          />
        </div>

        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos os cargos</SelectItem>
            {ROLE_ORDER.map((role) => (
              <SelectItem key={role} value={role}>
                {ROLE_LABELS[role]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {actionError && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={16} className="shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
          <WarningCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-20">
          {roleFilter !== ALL || search
            ? "Nenhum usuário encontrado com os filtros."
            : "Nenhum usuário cadastrado."}
        </p>
      ) : (
        <div className="rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuário</TableHead>
                <TableHead>Condomínio</TableHead>
                <TableHead>Cargo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((u) => {
                const isSelf = u.id === currentUserId;
                const isSaving = savingUserId === u.id;
                return (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar>
                          <AvatarFallback>
                            {u.name
                              .split(" ")
                              .map((part) => part[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {u.name}
                            {isSelf && (
                              <span className="ml-2 text-xs font-normal text-muted-foreground">
                                (você)
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {u.email}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground">
                        {u.condominiumId
                          ? u.condominiumId.slice(0, 8)
                          : "—"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Select
                        value={u.role}
                        onValueChange={(value) =>
                          handleRoleChange(u, value as UserRole)
                        }
                        disabled={isSelf || isSaving}
                      >
                        <SelectTrigger className={isSaving ? "opacity-60" : ""}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLE_ORDER.map((role) => (
                            <SelectItem key={role} value={role}>
                              {ROLE_LABELS[role]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {isSelf && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Você não pode alterar o próprio cargo.
                        </p>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}