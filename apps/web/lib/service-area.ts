import type { ComponentType } from "react";
import {
  ServiceArea,
  SERVICE_AREA_LABELS,
} from "@condo-app/shared-types";
import {
  Drop,
  Lightning,
  Wall,
  Plant,
  PaintBrush,
  Broom,
  Hammer,
} from "@phosphor-icons/react";

/**
 * Rótulos/ícones das áreas de serviço.
 *
 * As listas de solicitações, os cartões, o formulário e as estatísticas
 * repetiam o mesmo mapa de três áreas — e, com o WORKER_FLOW, a pergunta
 * virou "as sete" (SERVICE_AREA_LABELS no shared-types). Centralizando aqui o
 * enum deixa de ser lido em quatro lugares diferentes.
 */
type AreaIcon = ComponentType<{ size?: number; className?: string }>;

/**
 * Ícone por área. O lookup é um acesso ao mapa (não uma chamada) porque o
 * React Compiler recusa componente devolvido por função dentro do render.
 */
export const AREA_ICONS: Record<string, AreaIcon> = {
  [ServiceArea.HYDRAULIC]: Drop,
  [ServiceArea.ELECTRICAL]: Lightning,
  [ServiceArea.MASONRY]: Wall,
  [ServiceArea.GARDENING]: Plant,
  [ServiceArea.PAINTING]: PaintBrush,
  [ServiceArea.CLEANING]: Broom,
  [ServiceArea.CARPENTRY]: Hammer,
};

/** Cores do gráfico de "solicitações por área" (estatísticas). */
const AREA_COLORS: Record<ServiceArea, string> = {
  [ServiceArea.HYDRAULIC]: "#0ea5e9",
  [ServiceArea.ELECTRICAL]: "#f59e0b",
  [ServiceArea.MASONRY]: "#84cc16",
  [ServiceArea.GARDENING]: "#22c55e",
  [ServiceArea.PAINTING]: "#a855f7",
  [ServiceArea.CLEANING]: "#06b6d4",
  [ServiceArea.CARPENTRY]: "#f97316",
};

export function getAreaLabel(area: string): string {
  return SERVICE_AREA_LABELS[area as ServiceArea] ?? area;
}

/** Opções de `<select>`/filtro, na ordem do enum. */
export const AREA_OPTIONS: { value: ServiceArea; label: string }[] =
  Object.values(ServiceArea).map((value) => ({
    value,
    label: SERVICE_AREA_LABELS[value],
  }));

/** Séries do gráfico de áreas, na ordem do enum. */
export const AREA_SERIES: {
  key: ServiceArea;
  label: string;
  color: string;
}[] = Object.values(ServiceArea).map((value) => ({
  key: value,
  label: SERVICE_AREA_LABELS[value],
  color: AREA_COLORS[value],
}));
