"use client";

import type { IRequest, IStatusHistoryEntry, IAttachment } from "@condo-app/shared-types";
import { RequestStatus, ServiceArea } from "@condo-app/shared-types";
import { StatusActions } from "./status-actions";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Drop,
  Lightning,
  Wrench,
  User,
  ArrowLeft,
  Clock,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";

const STATUS_LABELS: Record<string, string> = {
  [RequestStatus.OPEN]: "Aberto",
  [RequestStatus.PENDING]: "Pendente",
  [RequestStatus.BUDGETING]: "Orçando",
  [RequestStatus.APPROVED]: "Aprovada",
  [RequestStatus.IN_PROGRESS]: "Em Execução",
  [RequestStatus.VALIDATING]: "Validando",
  [RequestStatus.ADJUSTING]: "Ajustando",
  [RequestStatus.COMPLETED]: "Concluída",
  [RequestStatus.CANCELED]: "Cancelada",
};

const AREA_CONFIG: Record<
  string,
  { label: string; icon: React.ComponentType<{ size?: number; className?: string }> }
> = {
  [ServiceArea.HYDRAULIC]: { label: "Hidráulica", icon: Drop },
  [ServiceArea.ELECTRICAL]: { label: "Elétrica", icon: Lightning },
  [ServiceArea.CONSTRUCTION]: { label: "Obra", icon: Wrench },
};

function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

function HistoryEntry({ entry }: { entry: IStatusHistoryEntry }) {
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <div className="size-2.5 rounded-full bg-zinc-700 mt-1.5 shrink-0" />
        <div className="w-px flex-1 bg-zinc-800 min-h-[1.5rem]" />
      </div>
      <div className="pb-4 flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-zinc-200">
            {entry.oldStatus
              ? `${STATUS_LABELS[entry.oldStatus] ?? entry.oldStatus} → ${STATUS_LABELS[entry.newStatus] ?? entry.newStatus}`
              : STATUS_LABELS[entry.newStatus] ?? entry.newStatus}
          </span>
          <span className="text-xs text-zinc-500 flex items-center gap-1">
            <Clock size={12} />
            {formatDate(entry.changedAt)}
          </span>
        </div>
        {entry.comment && (
          <p className="text-sm text-zinc-400 mt-1">{entry.comment}</p>
        )}
      </div>
    </div>
  );
}

export function RequestDetail({
  request,
  attachments = [],
  userRole,
  onStatusChange,
}: {
  request: IRequest;
  attachments?: IAttachment[];
  userRole: string;
  onStatusChange?: () => void;
}) {
  const router = useRouter();
  const areaConfig = AREA_CONFIG[request.area] ?? {
    label: request.area,
    icon: Wrench,
  };
  const AreaIcon = areaConfig.icon;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <button
        onClick={() => router.push("/dashboard/requests")}
        className="flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
      >
        <ArrowLeft size={16} />
        Voltar para solicitações
      </button>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <CardTitle className="text-xl sm:text-2xl">
                {request.title}
              </CardTitle>
              <CardDescription className="mt-2 space-y-1">
                <div className="flex items-center gap-2 flex-wrap text-sm">
                  <span className="flex items-center gap-1">
                    <User size={14} />
                    {request.requesterName}
                  </span>
                  <span className="text-zinc-600 dark:text-zinc-500">•</span>
                  <span className="flex items-center gap-1">
                    <AreaIcon size={14} />
                    {areaConfig.label}
                  </span>
                  <span className="text-zinc-600 dark:text-zinc-500">•</span>
                  <span>{formatDate(request.createdAt)}</span>
                </div>
              </CardDescription>
            </div>
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shrink-0 ${
                STATUS_BG[request.status] ?? "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
              }`}
            >
              {STATUS_LABELS[request.status] ?? request.status}
            </span>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
              Descrição
            </h4>
            <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
              {request.description}
            </p>
          </div>

          {attachments && attachments.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                Imagens Anexadas
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {attachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative aspect-video rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 hover:border-zinc-700 transition-all cursor-pointer block"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.url}
                      alt={att.originalName}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
                      <span className="text-[10px] text-zinc-300 truncate w-full">
                        {att.originalName}
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          <StatusActions
            request={request}
            userRole={userRole}
            onStatusChange={() => {
              router.refresh();
              onStatusChange?.();
            }}
          />

          {request.history && request.history.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-4">
                Histórico
              </h4>
              <div className="flex flex-col">
                {request.history.map((entry) => (
                  <HistoryEntry key={entry.id} entry={entry} />
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const STATUS_BG: Record<string, string> = {
  [RequestStatus.OPEN]:
    "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  [RequestStatus.PENDING]:
    "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
  [RequestStatus.BUDGETING]:
    "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  [RequestStatus.APPROVED]:
    "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  [RequestStatus.IN_PROGRESS]:
    "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400",
  [RequestStatus.VALIDATING]:
    "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  [RequestStatus.ADJUSTING]:
    "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400",
  [RequestStatus.COMPLETED]:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  [RequestStatus.CANCELED]:
    "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
};
