import type { ICondominium } from './condominium.interface.js'

/**
 * `ICondominium` é a resposta pública (`GET /condominium[/:id]`), que de
 * propósito não expõe o CNPJ. Este tipo é o que a tela de administração
 * consome via `GET /condominium/:id/details`, autenticada.
 */
export interface ICondominiumDetails extends ICondominium {
  cnpj: string
}
