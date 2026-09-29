import type { CondominiumRole } from '../enums/condominium-role.js'

/**
 * Vínculo criado pelo administrador.
 *
 * Diferente do `join()`, que nasce `PENDING` e espera o condomínio receptor,
 * aqui o admin é a autoridade: o vínculo entra `APPROVED` direto.
 */
export interface ICreateUserMembershipInput {
  condominiumId: string
  /** Cargo local. Default `RESIDENT`. */
  role?: CondominiumRole
}
