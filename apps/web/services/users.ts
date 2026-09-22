import type {
  IUser,
  IMember,
  IUserProspect,
  MembershipStatus,
  IFilterUserInput,
  IUpdateUserInput,
} from "@condo-app/shared-types";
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

export async function listUsers(
  params?: IFilterUserInput
): Promise<IUser[]> {
  const response = await api.get<IUser[]>("/users", {
    params,
  });
  return response.data;
}

export async function updateUser(
  userId: string,
  data: IUpdateUserInput
): Promise<IUser> {
  const response = await api.patch<IUser>(`/users/${userId}`, data);
  return response.data;
}

export async function listProspects(): Promise<IUserProspect[]> {
  const response = await api.get<IUserProspect[]>("/users/prospects");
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
