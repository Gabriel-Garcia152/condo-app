import type { IAttachment } from "@condo-app/shared-types";
import { api } from "@/lib/axios";

export async function getAttachmentsByRequest(
  requestId: string
): Promise<IAttachment[]> {
  const response = await api.get<IAttachment[]>(
    `/attachments/by-request/${requestId}`
  );
  return response.data;
}

export async function uploadAttachment(
  requestId: string,
  file: File,
  type: string
): Promise<IAttachment> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("requestId", requestId);
  formData.append("type", type);

  const response = await api.post<IAttachment>("/attachments", formData);
  return response.data;
}

export async function deleteAttachment(id: string): Promise<void> {
  await api.delete(`/attachments/${id}`);
}

export async function uploadAvatar(file: File): Promise<{ id: string; avatarUrl: string }> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.patch<{ id: string; avatarUrl: string }>(
    "/users/me/avatar",
    formData
  );
  return response.data;
}
