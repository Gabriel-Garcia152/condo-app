import type {
  IBudget,
  ICreateBudgetInput,
  IUpdateBudgetInput,
} from "@condo-app/shared-types";
import { api } from "@/lib/axios";

/**
 * Propostas de orçamento (WORKER_FLOW — decisão 7).
 *
 * O backend já aplica a visibilidade (decisão 2/Q1): o prestador recebe só a
 * própria proposta, o morador só a aprovada depois que a solicitação sai de
 * cotação e o síndico/admin todas. Aqui só espelhamos as rotas.
 */
export async function listBudgets(requestId: string): Promise<IBudget[]> {
  const response = await api.get<IBudget[]>(`/request/${requestId}/budgets`);
  return response.data;
}

export async function createBudget(
  requestId: string,
  data: ICreateBudgetInput
): Promise<IBudget> {
  const response = await api.post<IBudget>(
    `/request/${requestId}/budgets`,
    data
  );
  return response.data;
}

export async function updateBudget(
  budgetId: string,
  data: IUpdateBudgetInput
): Promise<IBudget> {
  const response = await api.patch<IBudget>(`/budgets/${budgetId}`, data);
  return response.data;
}

/** Retira a própria proposta enquanto a cotação segue aberta. */
export async function deleteBudget(budgetId: string): Promise<void> {
  await api.delete(`/budgets/${budgetId}`);
}

/**
 * Aprova uma proposta: as demais viram `REJECTED`, o prestador é atribuído e a
 * solicitação sobe para `APPROVED` — tudo na mesma transação do backend.
 */
export async function approveBudget(
  requestId: string,
  budgetId: string
): Promise<void> {
  await api.post(`/request/${requestId}/budgets/${budgetId}/approve`);
}
