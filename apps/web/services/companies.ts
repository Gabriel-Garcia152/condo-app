import type {
  ICompany,
  ICreateCompanyInput,
  IUpdateCompanyInput,
} from "@condo-app/shared-types";
import { api } from "@/lib/axios";

/**
 * Catálogo de empresas (revisão 4.1): é de onde sai o `companyId` exigido ao
 * tornar alguém prestador — sem este select o admin não consegue salvar o
 * vínculo empresa↔prestador.
 */
export async function listCompanies(): Promise<ICompany[]> {
  const response = await api.get<ICompany[]>("/companies");
  return response.data;
}

/** Busca empresas por nome ou CNPJ (tela de administração). */
export async function searchCompanies(search: string): Promise<ICompany[]> {
  const response = await api.get<ICompany[]>("/companies", {
    params: { search },
  });
  return response.data;
}

export async function createCompany(
  data: ICreateCompanyInput
): Promise<ICompany> {
  const response = await api.post<ICompany>("/companies", data);
  return response.data;
}

export async function updateCompany(
  id: string,
  data: IUpdateCompanyInput
): Promise<ICompany> {
  const response = await api.patch<ICompany>(`/companies/${id}`, data);
  return response.data;
}