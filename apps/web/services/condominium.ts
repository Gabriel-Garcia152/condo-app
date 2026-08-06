import type { ICondominium, MembershipStatus } from "@condo-app/shared-types";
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

export async function joinCondominium(
  condominiumId: string
): Promise<{ status: MembershipStatus }> {
  const response = await api.post<{ status: MembershipStatus }>(
    `/condominium/${condominiumId}/join`
  );
  return response.data;
}
