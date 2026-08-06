import type { IUser, IMember, MembershipStatus } from "@condo-app/shared-types";
import { api } from "@/lib/axios";

export async function getMe(): Promise<IUser> {
  const response = await api.get<IUser>("/users/me");
  return response.data;
}

export async function updateMe(data: {
  name?: string;
}): Promise<IUser> {
  const response = await api.patch<IUser>("/users/me", data);
  return response.data;
}

export async function listMembers(
  condominiumId: string,
  status?: MembershipStatus
): Promise<IMember[]> {
  const response = await api.get<IMember[]>(
    `/condominium/${condominiumId}/members`,
    { params: status ? { status } : {} }
  );
  return response.data;
}

export async function updateUserAccess(
  userId: string,
  data: { status: MembershipStatus; condominiumId?: string }
): Promise<IUser> {
  const response = await api.patch<IUser>(`/users/${userId}/access`, data);
  return response.data;
}
