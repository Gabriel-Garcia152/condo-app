import type { IRequest, ICreateRequestInput } from "@condo-app/shared-types";
import { api } from "@/lib/axios";

export async function listRequests(params?: {
  status?: string;
}): Promise<IRequest[]> {
  const response = await api.get<IRequest[]>("/request", { params });
  return response.data;
}

export async function getRequest(id: string): Promise<IRequest> {
  const response = await api.get<IRequest>(`/request/${id}`);
  return response.data;
}

export async function createRequest(
  data: ICreateRequestInput
): Promise<IRequest> {
  const response = await api.post<IRequest>("/request", data);
  return response.data;
}
