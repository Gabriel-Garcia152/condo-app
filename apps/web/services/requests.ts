import type {
  IRequest,
  ICreateRequestInput,
  IUpdateRequestInput,
  IUpdateStatusInput,
} from "@condo-app/shared-types";
import { api } from "@/lib/axios";

export async function listRequests(params?: {
  status?: string;
  area?: string;
  mine?: boolean;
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

export async function updateRequest(
  id: string,
  data: IUpdateRequestInput
): Promise<IRequest> {
  const response = await api.patch<IRequest>(`/request/${id}`, data);
  return response.data;
}

export async function updateRequestStatus(
  id: string,
  data: IUpdateStatusInput
): Promise<IRequest> {
  const response = await api.patch<IRequest>(`/request/${id}/status`, data);
  return response.data;
}

export async function deleteRequest(id: string): Promise<void> {
  await api.delete(`/request/${id}`);
}
