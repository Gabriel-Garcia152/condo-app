import type { IUser } from "@condo-app/shared-types";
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
