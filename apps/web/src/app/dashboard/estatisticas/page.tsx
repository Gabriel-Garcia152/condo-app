"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ChartBar,
  ClipboardText,
  Users,
  UserPlus,
  ShieldSlash,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  MembershipStatus,
  RequestStatus,
  ServiceArea,
  CondominiumRole,
} from "@condo-app/shared-types";
import type { IDashboardStats } from "@condo-app/shared-types";
import { useAuth } from "@/providers/auth-context";
import { getCondominium, getDashboardStats } from "@/services/condominium";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const REQUEST_STATUS_ORDER: {
  key: RequestStatus;
  label: string;
  color: string;
}[] = [
  { key: RequestStatus.OPEN, label: "Abertas", color: "#3b82f6" },
  { key: RequestStatus.PENDING, label: "Pendentes (triagem)", color: "#f59e0b" },
  { key: RequestStatus.BUDGETING, label: "Orçando", color: "#f97316" },
  { key: RequestStatus.APPROVED, label: "Aprovadas", color: "#06b6d4" },
  { key: RequestStatus.IN_PROGRESS, label: "Em execução", color: "#2563eb" },
  { key: RequestStatus.VALIDATING, label: "Validando", color: "#8b5cf6" },
  { key: RequestStatus.ADJUSTING, label: "Ajuste necessário", color: "#fb7185" },
  { key: RequestStatus.COMPLETED, label: "Concluídas", color: "#10b981" },
  { key: RequestStatus.CANCELED, label: "Canceladas", color: "#71717a" },
];

const AREA_ORDER: { key: ServiceArea; label: string; color: string }[] = [
  { key: ServiceArea.HYDRAULIC, label: "Hidráulica", color: "#0ea5e9" },
  { key: ServiceArea.ELECTRICAL, label: "Elétrica", color: "#f59e0b" },
  { key: ServiceArea.CONSTRUCTION, label: "Obra", color: "#84cc16" },
];

const MEMBERSHIP_ORDER: {
  key: MembershipStatus;
  label: string;
  color: string;
}[] = [
  { key: MembershipStatus.APPROVED, label: "Aprovados", color: "#10b981" },
  { key: MembershipStatus.PENDING, label: "Pendentes", color: "#f59e0b" },
  { key: MembershipStatus.REJECTED, label: "Recusados", color: "#ef4444" },
];

/**
 * Este gráfico é por role **de vínculo**. Roles globais (`WORKER`,
 * `PLATFORM_ADMIN`) não aparecem aqui: elas não são moradores nem síndicos
 * deste condomínio.
 */
const ROLE_ORDER: { key: CondominiumRole; label: string; color: string }[] = [
  { key: CondominiumRole.SYNDIC, label: "Síndico", color: "#8b5cf6" },
  { key: CondominiumRole.RESIDENT, label: "Morador", color: "#3b82f6" },
];

interface BarDatum {
  label: string;
  value: number;
  color: string;
}

function BarList({ data, total }: { data: BarDatum[]; total: number }) {
  return (
    <div className="space-y-4">
      {data.map(({ label, value, color }) => (
        <div key={label}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-muted-foreground">{label}</span>
            <span className="shrink-0 font-semibold">{value}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full"
              style={{
                width:
                  total > 0
                    ? `${Math.max(value > 0 ? 3 : 0, (value / total) * 100)}%`
                    : "0%",
                backgroundColor: color,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function Donut({ data, total }: { data: BarDatum[]; total: number }) {
  if (total === 0) return null;

  const slices = data
    .filter((d) => d.value > 0)
    .reduce(
      (state, d) => {
        const from = (state.acc / total) * 100;
        const nextAcc = state.acc + d.value;
        const to = (nextAcc / total) * 100;
        return {
          acc: nextAcc,
          slices: [...state.slices, `${d.color} ${from}% ${to}%`],
        };
      },
      { acc: 0, slices: [] as string[] }
    ).slices.join(", ");

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div
        className="relative size-36 shrink-0 rounded-full"
        style={{ background: `conic-gradient(${slices})` }}
      >
        <div className="absolute inset-4 flex items-center justify-center rounded-full bg-card">
          <span className="text-2xl font-bold">{total}</span>
        </div>
      </div>
      <ul className="w-full space-y-2">
        {data.map(({ label, value, color }) => (
          <li
            key={label}
            className="flex items-center justify-between gap-2 text-sm"
          >
            <span className="flex items-center gap-2 text-muted-foreground">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
              {label}
            </span>
            <span className="font-medium">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  to,
  accent,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  to?: string;
  accent?: string;
}) {
  const inner = (
    <Card className="h-full">
      <CardContent className="flex items-center gap-3 p-4">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white"
          style={{ backgroundColor: accent ?? "#2563eb" }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-2xl font-bold leading-none">{value}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );

  if (to) {
    return (
      <Link href={to} className="block h-full">
        {inner}
      </Link>
    );
  }
  return inner;
}

export default function EstatisticasPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<IDashboardStats | null>(null);
  const [condominiumName, setCondominiumName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.condominiumId) return;

    getCondominium(user.condominiumId)
      .then((c) => setCondominiumName(c.name))
      .catch(() => {});

    getDashboardStats(user.condominiumId)
      .then(setStats)
      .catch(() => setError("Erro ao carregar as estatísticas. Tente novamente."))
      .finally(() => setIsLoading(false));
  }, [user?.condominiumId]);

  if (!user) return null;

  if (user.role !== CondominiumRole.SYNDIC || !user.condominiumId) {
    return (
      <div className="text-center py-20">
        <div className="flex justify-center mb-4 text-muted-foreground">
          <ShieldSlash size={40} weight="thin" />
        </div>
        <p className="text-muted-foreground text-sm">
          Apenas síndicos podem ver as estatísticas do condomínio.
        </p>
        <Link
          href="/dashboard"
          className="inline-block mt-4 text-sm text-blue-600 hover:underline dark:text-blue-400"
        >
          Voltar ao painel
        </Link>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800 border border-red-100 dark:bg-red-950/30 dark:border-red-900/30 dark:text-red-400">
        <WarningCircle size={20} className="shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const statusData = REQUEST_STATUS_ORDER.map((o) => ({
    label: o.label,
    color: o.color,
    value: stats?.requests.byStatus[o.key] ?? 0,
  }));

  const areaData = AREA_ORDER.map((o) => ({
    label: o.label,
    color: o.color,
    value: stats?.requests.byArea[o.key] ?? 0,
  }));

  const membershipData = MEMBERSHIP_ORDER.map((o) => ({
    label: o.label,
    color: o.color,
    value: stats?.users.byMembershipStatus[o.key] ?? 0,
  }));

  const roleData = ROLE_ORDER.map((o) => ({
    label: o.label,
    color: o.color,
    value: stats?.users.byCondominiumRole[o.key] ?? 0,
  })).filter((d) => d.value > 0);

  const pendingMembers = membershipData.find(
    (d) => d.label === "Pendentes"
  )?.value;

  return (
    <div>
      <div className="mb-6 flex items-center gap-3 min-w-0">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
          <ChartBar size={22} weight="duotone" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-xl sm:text-2xl font-bold">
            Estatísticas
          </h1>
          <p className="truncate text-sm text-muted-foreground">
            {condominiumName && (
              <>
                <span className="text-foreground">Visão geral</span> •{" "}
                {condominiumName}
              </>
            )}
          </p>
        </div>
      </div>

      {isLoading && !stats ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      ) : stats ? (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Solicitações no total"
              value={stats.requests.total}
              accent="#2563eb"
              icon={<ClipboardText size={20} />}
              to="/dashboard/requests"
            />
            <StatCard
              label="Solicitações abertas"
              value={stats.requests.byStatus[RequestStatus.OPEN] ?? 0}
              accent="#06b6d4"
              icon={<ClipboardText size={20} />}
              to="/dashboard/requests"
            />
            <StatCard
              label="Moradores aprovados"
              value={stats.users.byMembershipStatus[MembershipStatus.APPROVED] ?? 0}
              accent="#10b981"
              icon={<Users size={20} />}
              to="/dashboard/moradores"
            />
            <StatCard
              label="Entradas pendentes"
              value={pendingMembers ?? 0}
              accent="#f59e0b"
              icon={<UserPlus size={20} />}
              to="/dashboard/moradores"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Solicitações por status</CardTitle>
                <CardDescription>
                  Distribuição de todas as solicitações do condomínio.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <BarList data={statusData} total={stats.requests.total} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Solicitações por área</CardTitle>
                <CardDescription>
                  Volume de solicitações por tipo de serviço.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <BarList data={areaData} total={stats.requests.total} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Usuários por situação</CardTitle>
                <CardDescription>
                  Cadastro de moradores e candidatos no condomínio.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Donut data={membershipData} total={stats.users.total} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Usuários por perfil</CardTitle>
                <CardDescription>
                  Papel de cada pessoa vinculada ao condomínio.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {roleData.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Sem usuários vinculados ainda.
                  </p>
                ) : (
                  <BarList data={roleData} total={stats.users.total} />
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}