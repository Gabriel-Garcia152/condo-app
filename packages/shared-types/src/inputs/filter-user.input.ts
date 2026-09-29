import type { GlobalRole } from '../enums/global-role.js'
import type { CondominiumRole } from '../enums/condominium-role.js'

/** Os dois filtros são independentes: um busca por role de condomínio, o outro por role global. */
export interface IFilterUserInput {
  role?: CondominiumRole
  platformRole?: GlobalRole
  condominiumId?: string
}
