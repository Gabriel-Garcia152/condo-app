import type { IRating } from "@condo-app/shared-types";
import { api } from "@/lib/axios";

export interface IRateInput {
  score: number;
  comment?: string;
}

/** Avaliação da solicitação, ou `null` quando ninguém avaliou ainda. */
export async function getRating(requestId: string): Promise<IRating | null> {
  const response = await api.get<IRating | null>(
    `/request/${requestId}/rating`
  );
  return response.data;
}

/**
 * Registra a avaliação (decisão 6/Q2): 1 por solicitação, autor é o morador
 * solicitante ou o síndico. O backend responde 409 se já existir nota.
 */
export async function createRating(
  requestId: string,
  data: IRateInput
): Promise<IRating> {
  const response = await api.post<IRating>(
    `/request/${requestId}/rating`,
    data
  );
  return response.data;
}
