import type {
  ICondominiumRestriction,
  ICreateRestrictionInput,
  IRestrictionTargets,
} from "@condo-app/shared-types";
import { api } from "@/lib/axios";

/** Bloqueio prestador OU empresa (decisão 8): o alvo é exclusivo. */
export type IRestrictionTarget = Omit<
  ICreateRestrictionInput,
  "condominiumId"
>;

export async function listRestrictions(
  condominiumId: string
): Promise<ICondominiumRestriction[]> {
  const response = await api.get<ICondominiumRestriction[]>(
    `/condominium/${condominiumId}/restrictions`
  );
  return response.data;
}

export async function listRestrictionTargets(
  condominiumId: string
): Promise<IRestrictionTargets> {
  const response = await api.get<IRestrictionTargets>(
    `/condominium/${condominiumId}/restrictions/targets`
  );
  return response.data;
}

export async function createRestriction(
  condominiumId: string,
  data: IRestrictionTarget
): Promise<ICondominiumRestriction> {
  const response = await api.post<ICondominiumRestriction>(
    `/condominium/${condominiumId}/restrictions`,
    data
  );
  return response.data;
}

export async function deleteRestriction(
  condominiumId: string,
  restrictionId: string
): Promise<void> {
  await api.delete(
    `/condominium/${condominiumId}/restrictions/${restrictionId}`
  );
}
