import type {
  IUser,
  IMember,
  IUserProspect,
  IUserMembershipSummary,
  MembershipStatus,
  CondominiumRole,
  ICreateUserMembershipInput,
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

/**
 * Admin vincula o usuário a um condomínio, já aprovado.
 *
 * `upsert` no backend: se o par `(usuário, condomínio)` já existir — inclusive
 * como pedido pendente — a chamada promove e ajusta o cargo local em vez de
 * falhar por causa da chave única.
 */
export async function addUserMembership(
  userId: string,
  data: ICreateUserMembershipInput
): Promise<IUser> {
  const response = await api.post<IUser>(`/users/${userId}/memberships`, data);
  return response.data;
}

/** Remove o vínculo. Se o condomínio removido era o ativo, o escopo migra. */
export async function removeUserMembership(
  userId: string,
  condominiumId: string
): Promise<void> {
  await api.delete(`/users/${userId}/memberships/${condominiumId}`);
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
  data: {
    status: MembershipStatus;
    condominiumId?: string;
    role?: CondominiumRole;
  }
): Promise<IUser> {
  const response = await api.patch<IUser>(`/users/${userId}/access`, data);
  return response.data;
}

/** Vínculos aprovados do usuário atual, para o switcher de condomínio. */
export async function listMyCondominiums(): Promise<
  IUserMembershipSummary[]
> {
  const response = await api.get<IUserMembershipSummary[]>(
    "/users/me/condominiums"
  );
  return response.data;
}

/**
 * Troca o condomínio ativo. O backend exige vínculo próprio e aprovado, então
 * um id arbitrário aqui resulta em 404/403 em vez de trocar o escopo.
 */
export async function switchActiveCondominium(
  condominiumId: string
): Promise<IUser> {
  const response = await api.patch<IUser>("/users/me/active-condominium", {
    condominiumId,
  });
  return response.data;
}
