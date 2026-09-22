import type {
  ICondominium,
  MembershipStatus,
  ICreateCondominiumInput,
  IDashboardStats,
} from "@condo-app/shared-types";
import { api } from "@/lib/axios";

export async function getCondominium(id: string): Promise<ICondominium> {
  const response = await api.get<ICondominium>(`/condominium/${id}`);
  return response.data;
}

export async function searchCondominiums(
  search: string
): Promise<ICondominium[]> {
  const response = await api.get<ICondominium[]>("/condominium", {
    params: { search },
  });
  return response.data;
}

export async function createCondominium(
  data: ICreateCondominiumInput
): Promise<ICondominium> {
  const response = await api.post<ICondominium>("/condominium", data);
  return response.data;
}

export async function getDashboardStats(
  condominiumId: string
): Promise<IDashboardStats> {
  const response = await api.get<IDashboardStats>(
    `/condominium/${condominiumId}/stats`
  );
  return response.data;
}

export async function joinCondominium(
  condominiumId: string
): Promise<{ status: MembershipStatus }> {
  const response = await api.post<{ status: MembershipStatus }>(
    `/condominium/${condominiumId}/join`
  );
  return response.data;
}
