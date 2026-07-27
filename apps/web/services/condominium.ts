import type { ICondominium } from "@condo-app/shared-types";
import { api } from "@/lib/axios";

export async function getCondominium(id: string): Promise<ICondominium> {
  const response = await api.get<ICondominium>(`/condominium/${id}`);
  return response.data;
}
