"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowCounterClockwise,
  Briefcase,
  Buildings,
  CheckCircle,
  CircleDashed,
  ClockCountdown,
  CrownSimple,
  DotsThreeVertical,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  SignIn,
  UserGear,
  UserMinus,
  WarningCircle,
  Check,
  X,
} from "@phosphor-icons/react";
import { MembershipStatus } from "@condo-app/shared-types";
import type {
  ICondominium,
  ICompany,
  IUser,
  IUserMembershipSummary,
  IUserProspect,
} from "@condo-app/shared-types";
import { createCondominium, searchCondominiums } from "@/services/condominium";
import {
  createCompany,
  searchCompanies,
} from "@/services/companies";
import { CondominiumEditDialog } from "@/components/admin/condominium-edit-dialog";
import { CompanyEditDialog } from "@/components/admin/company-edit-dialog";
import { formatCnpj, onlyDigits } from "@/lib/cnpj";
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
import {
  GLOBAL_SCOPE_LABELS,
  USER_STATUS_LABELS,
  VISIBLE_LINKS,
  filterUsers,
  formatLinkLabel,
  getGlobalScope,
  getInitials,
  getUserLinks,
  getUserStatus,
  type GlobalScope,
  type UserStatus,
} from "@/lib/admin-users";
import { UserPermissionsDialog } from "@/components/admin/user-permissions-dialog";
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
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const ALL = "ALL";

const CREATE_CONDOMINIUM_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  409: "Já existe um condomínio com este CNPJ.",
};

const CREATE_COMPANY_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  409: "Já existe uma empresa com este CNPJ.",
};

const UPDATE_USER_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Verifique as informações e tente novamente.",
  403: "Você não tem permissão para alterar este usuário.",
};

type Tab = "condominiums" | "companies" | "entradas" | "users";

export function AdminDashboard({ currentUserId }: { currentUserId: string }) {
  const [tab, setTab] = useState<Tab>("condominiums");

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl sm:text-2xl font-bold">Administração</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cadastre condomínios e empresas, e gerencie os cargos dos usuários do
          sistema.
        </p>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2">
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
          onClick={() => setTab("companies")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            tab === "companies"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          }`}
        >
          <Briefcase size={18} />
          Empresas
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
      ) : tab === "companies" ? (
        <CompaniesTab />
      ) : tab === "entradas" ? (
        <ProspectsTab />
      ) : (
        <UsersTab currentUserId={currentUserId} />
      )}
    </div>
  );
}

/* ------------------------------ Condomínios ------------------------------ */

function CondominiumsTab() {
  const [condominiums, setCondominiums] = useState<ICondominium[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [editingCondominium, setEditingCondominium] =
    useState<ICondominium | null>(null);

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
    if (onlyDigits(cnpj).length !== 14)
      errors.cnpj = "CNPJ deve ter 14 dígitos.";
    if (!address.trim()) errors.address = "Informe o endereço.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsCreating(true);
    try {
      await createCondominium({
        name: name.trim(),
        cnpj: onlyDigits(cnpj),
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
              <button
                key={condo.id}
                type="button"
                onClick={() => setEditingCondominium(condo)}
                aria-label={`Editar ${condo.name}`}
                className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:border-blue-800 dark:hover:bg-blue-950/20"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                  <Buildings size={18} weight="duotone" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{condo.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {condo.address}
                  </p>
                </div>
                <PencilSimple
                  size={16}
                  className="mt-0.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            ))}
        </CardContent>
      </Card>

      {editingCondominium ? (
        <CondominiumEditDialog
          condominium={editingCondominium}
          open
          onOpenChange={(next) => {
            if (!next) setEditingCondominium(null);
          }}
          onSaved={(updated) =>
            setCondominiums((prev) =>
              prev.map((c) => (c.id === updated.id ? updated : c))
            )
          }
        />
      ) : null}
    </div>
  );
}

/* -------------------------------- Empresas -------------------------------- */

function CompaniesTab() {
  const [companies, setCompanies] = useState<ICompany[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [editingCompany, setEditingCompany] = useState<ICompany | null>(null);

  const [name, setName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    cnpj?: string;
  }>({});
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadCompanies = useCallback(async () => {
    setIsLoadingList(true);
    setListError(null);
    try {
      setCompanies(await searchCompanies(search.trim()));
    } catch {
      setListError("Erro ao carregar empresas. Tente novamente.");
    } finally {
      setIsLoadingList(false);
    }
  }, [search]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCompanies();
  }, [loadCompanies]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccess(null);

    const errors: typeof fieldErrors = {};
    if (name.trim().length < 3) errors.name = "Informe o nome da empresa.";
    if (onlyDigits(cnpj).length !== 14)
      errors.cnpj = "CNPJ deve ter 14 dígitos.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsCreating(true);
    try {
      await createCompany({
        name: name.trim(),
        cnpj: onlyDigits(cnpj),
      });
      setSuccess("Empresa cadastrada com sucesso.");
      setName("");
      setCnpj("");
      await loadCompanies();
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, CREATE_COMPANY_MESSAGES));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Cadastrar empresa</CardTitle>
          <CardDescription>
            A empresa fica disponível para vincular aos prestadores no
            formulário de permissões.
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
              placeholder="Ex.: Alfa Manutenção"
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
              Cadastrar empresa
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Empresas cadastradas</CardTitle>
          <CardDescription>
            {companies.length} empresa(s) no sistema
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
              placeholder="Buscar por nome ou CNPJ..."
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

          {!isLoadingList && !listError && companies.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-6">
              {search.trim()
                ? "Nenhuma empresa encontrada com essa busca."
                : "Nenhuma empresa cadastrada ainda."}
            </p>
          )}

          {!isLoadingList &&
            companies.map((company) => (
              <button
                key={company.id}
                type="button"
                onClick={() => setEditingCompany(company)}
                aria-label={`Editar ${company.name}`}
                className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:border-blue-800 dark:hover:bg-blue-950/20"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                  <Briefcase size={18} weight="duotone" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{company.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatCnpj(company.cnpj)}
                  </p>
                </div>
                <PencilSimple
                  size={16}
                  className="mt-0.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            ))}
        </CardContent>
      </Card>

      {editingCompany ? (
        <CompanyEditDialog
          company={editingCompany}
          open
          onOpenChange={(next) => {
            if (!next) setEditingCompany(null);
          }}
          onSaved={(updated) =>
            setCompanies((prev) =>
              prev.map((c) => (c.id === updated.id ? updated : c))
            )
          }
        />
      ) : null}
    </div>
  );
}

/* -------------------------------- Utilidades ------------------------------ */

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

/**
 * Colunas da tabela de usuários.
 *
 * A versão anterior tinha "Condomínio" e "Cargo" e tentava jogar escopo global
 * e escopo por condomínio na mesma coluna. Depois da divisão do enum isso é
 * falso: um síndico do Horizon pode ser morador do Flores e, ao mesmo tempo,
 * nada disso compete com um cargo global. Por isso a tabela separa
 * "Nível Global" de "Condomínios Vinculados" — são dois eixos, e nenhum dos
 * dois é o "cargo" do usuário.
 */

const GLOBAL_FILTER_OPTIONS: {
  value: GlobalScope | "ALL";
  label: string;
}[] = [
  { value: ALL, label: "Todos" },
  { value: "PLATFORM_ADMIN", label: "Apenas Admins" },
  { value: "WORKER", label: "Apenas Prestadores" },
  { value: "NONE", label: "Apenas Usuários" },
];

function UsersTab({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<IUser[]>([]);
  const [condominiums, setCondominiums] = useState<ICondominium[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<GlobalScope | "ALL">("ALL");
  const [condominiumFilter, setCondominiumFilter] = useState<string>("ALL");

  const [editingUser, setEditingUser] = useState<IUser | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Sem parâmetros: os filtros são de client, porque a lista já vem com
      // todos os vínculos e o balde "Usuários comuns" (sem cargo global) não
      // tem como ser perguntado à API.
      setUsers(await listUsers());
      setCondominiums(await searchCondominiums(""));
    } catch {
      setError("Erro ao carregar usuários. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchUsers();
  }, [fetchUsers]);

  const filtered = useMemo(
    () => filterUsers(users, { search, scope, condominiumId: condominiumFilter }),
    [users, search, scope, condominiumFilter]
  );

  const handleSaved = (updated: IUser) => {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
  };

  const handleToggleActive = async (user: IUser) => {
    if (savingUserId) return;
    setSavingUserId(user.id);
    setActionError(null);
    try {
      const updated = await updateUser(user.id, { isActive: !user.isActive });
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
            aria-label="Buscar por nome ou e-mail"
            className="pl-9"
          />
        </div>

        <Select
          value={scope}
          onValueChange={(value) =>
            setScope(value as GlobalScope | "ALL")
          }
        >
          <SelectTrigger className="w-44" aria-label="Filtrar por nível global">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GLOBAL_FILTER_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={condominiumFilter}
          onValueChange={setCondominiumFilter}
        >
          <SelectTrigger className="w-56" aria-label="Filtrar por condomínio">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos os condomínios</SelectItem>
            {condominiums.map((condo) => (
              <SelectItem key={condo.id} value={condo.id}>
                {condo.name}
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
          {search || scope !== ALL || condominiumFilter !== ALL
            ? "Nenhum usuário encontrado com os filtros."
            : "Nenhum usuário cadastrado."}
        </p>
      ) : (
        <div className="rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuário</TableHead>
                <TableHead>Nível Global</TableHead>
                <TableHead>Condomínios Vinculados</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-12 text-right">
                  <span className="sr-only">Ações</span>
                </TableHead>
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
                            {getInitials(u.name)}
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
                      <GlobalScopeBadge scope={getGlobalScope(u)} />
                    </TableCell>

                    <TableCell>
                      <CondominiumLinks links={getUserLinks(u)} />
                    </TableCell>

                    <TableCell>
                      <UserStatusBadge status={getUserStatus(u)} />
                    </TableCell>

                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={`Ações para ${u.name}`}
                            disabled={isSaving}
                          >
                            <DotsThreeVertical size={16} weight="bold" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => setEditingUser(u)}
                          >
                            <PencilSimple size={16} />
                            Editar Permissões &amp; Vínculos
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            disabled={isSelf}
                            onSelect={() => void handleToggleActive(u)}
                          >
                            {u.isActive === false ? (
                              <ArrowCounterClockwise size={16} />
                            ) : (
                              <UserMinus size={16} />
                            )}
                            {u.isActive === false
                              ? "Reativar Usuário"
                              : "Desativar Usuário"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {editingUser ? (
        <UserPermissionsDialog
          user={editingUser}
          open
          onOpenChange={(open) => {
            if (!open) setEditingUser(null);
          }}
          onSaved={handleSaved}
          onChanged={fetchUsers}
        />
      ) : null}
    </div>
  );
}

/**
 * Badge do nível global. As três variantes existem para que o admin leia a
 * diferença de privilégio sem abrir nada: admin global se destaca, prestador
 * fica em tom neutro e "usuário comum" some visualmente — que é o certo, já
 * que é a maioria e não tem nada de excepcional.
 */
function GlobalScopeBadge({ scope }: { scope: GlobalScope }) {
  if (scope === "PLATFORM_ADMIN") {
    return (
      <Badge className="gap-1 border-blue-500/30 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
        <CrownSimple size={12} weight="fill" />
        {GLOBAL_SCOPE_LABELS.PLATFORM_ADMIN}
      </Badge>
    );
  }

  if (scope === "WORKER") {
    return (
      <Badge variant="secondary" className="gap-1">
        <Briefcase size={12} weight="fill" />
        {GLOBAL_SCOPE_LABELS.WORKER}
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="text-muted-foreground">
      {GLOBAL_SCOPE_LABELS.NONE}
    </Badge>
  );
}

function UserStatusBadge({ status }: { status: UserStatus }) {
  if (status === "INACTIVE") {
    return (
      <Badge variant="destructive" className="gap-1">
        <CircleDashed size={12} weight="fill" />
        {USER_STATUS_LABELS.INACTIVE}
      </Badge>
    );
  }

  if (status === "PENDING") {
    return (
      <Badge className="gap-1 border-amber-500/30 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
        <ClockCountdown size={12} weight="fill" />
        {USER_STATUS_LABELS.PENDING}
      </Badge>
    );
  }

  return (
    <Badge className="gap-1 border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
      <CheckCircle size={12} weight="fill" />
      {USER_STATUS_LABELS.ACTIVE}
    </Badge>
  );
}

/**
 * Lista de condomínios com o cargo local entre parênteses.
 *
 * Mostra o nome, nunca o id: `0b90f232` não diz nada a ninguém, e era
 * exatamente o que a coluna antiga exibia. Acima de dois vínculos o resto vai
 * para um popover, senão a linha vira uma parede de badges e a tabela perde a
 * leitura de relance.
 */
function CondominiumLinks({ links }: { links: IUserMembershipSummary[] }) {
  if (links.length === 0) {
    return <span className="text-xs text-muted-foreground">Sem vínculo</span>;
  }

  const [visible, hidden] = [
    links.slice(0, VISIBLE_LINKS),
    links.slice(VISIBLE_LINKS),
  ];

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visible.map((link) => (
        <Badge
          key={link.condominiumId}
          variant="outline"
          className="max-w-56 gap-1 font-normal"
        >
          <Buildings size={12} weight="duotone" className="shrink-0" />
          <span className="truncate">{formatLinkLabel(link)}</span>
        </Badge>
      ))}

      {hidden.length > 0 ? (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              +{hidden.length} mais
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Todos os vínculos
            </p>
            <ul className="space-y-1.5">
              {links.map((link) => (
                <li
                  key={link.condominiumId}
                  className="flex items-center gap-2 text-sm"
                >
                  <Buildings
                    size={14}
                    weight="duotone"
                    className="shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {formatLinkLabel(link)}
                  </span>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
