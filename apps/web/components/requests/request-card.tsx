"use client";

import Link from "next/link";
import type { IRequest } from "@condo-app/shared-types";
import {
  RequestStatus,
  ServiceArea,
} from "@condo-app/shared-types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Drop, Lightning, Wrench, User } from "@phosphor-icons/react";

const STATUS_CONFIG: Record<
  string,
  { label: string; className: string }
> = {
  [RequestStatus.OPEN]: {
    label: "Aberto",
    className:
      "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  },
  [RequestStatus.PENDING]: {
    label: "Pendente",
    className:
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
  },
  [RequestStatus.BUDGETING]: {
    label: "Orçando",
    className:
      "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  },
  [RequestStatus.APPROVED]: {
    label: "Aprovada",
    className:
      "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  },
  [RequestStatus.IN_PROGRESS]: {
    label: "Em Execução",
    className:
      "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400",
  },
  [RequestStatus.VALIDATING]: {
    label: "Validando",
    className:
      "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  },
  [RequestStatus.ADJUSTING]: {
    label: "Ajustando",
    className:
      "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400",
  },
  [RequestStatus.COMPLETED]: {
    label: "Concluída",
    className:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  },
  [RequestStatus.CANCELED]: {
    label: "Cancelada",
    className:
      "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  },
};

const AREA_CONFIG: Record<
  string,
  { label: string; icon: React.ComponentType<{ size?: number; className?: string }> }
> = {
  [ServiceArea.HYDRAULIC]: { label: "Hidráulica", icon: Drop },
  [ServiceArea.ELECTRICAL]: { label: "Elétrica", icon: Lightning },
  [ServiceArea.CONSTRUCTION]: { label: "Obra", icon: Wrench },
};

function StatusBadge({ status }: { status: string }) {
  const config = STATUS_CONFIG[status] ?? {
    label: status,
    className:
      "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${config.className}`}
    >
      {config.label}
    </span>
  );
}

function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

export function RequestCard({ request }: { request: IRequest }) {
  const areaConfig = AREA_CONFIG[request.area] ?? {
    label: request.area,
    icon: Wrench,
  };
  const AreaIcon = areaConfig.icon;

  return (
    <Link href={`/dashboard/requests/${request.id}`}>
      <Card className="hover:border-zinc-700 transition-colors cursor-pointer">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <CardTitle className="text-base font-semibold truncate">
                {request.title}
              </CardTitle>
              <CardDescription className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="flex items-center gap-1 text-xs">
                  <User size={12} />
                  {request.requesterName}
                </span>
                <span className="text-zinc-600 dark:text-zinc-500">•</span>
                <span className="flex items-center gap-1 text-xs">
                  <AreaIcon size={14} />
                  {areaConfig.label}
                </span>
                <span className="text-zinc-600 dark:text-zinc-500">•</span>
                <span className="text-xs">{formatDate(request.createdAt)}</span>
              </CardDescription>
            </div>
            <StatusBadge status={request.status} />
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2">
            {request.description}
          </p>
        </CardContent>
      </Card>
    </Link>
  );
}
