import type { GlobalRole } from '../enums/global-role.js'
import type { CondominiumRole } from '../enums/condominium-role.js'
import type { ServiceArea } from '../enums/service-area.js'

/**
 * `platformRole` e `role` são mutuamente exclusivos por condomínio:
 *
 * - `platformRole = WORKER` exige `companyId` + `trade` (vínculo de empresa) e
 *   proíbe `condominiumId`
 * - `platformRole = PLATFORM_ADMIN` proíbe `condominiumId`
 * - sem `platformRole` (omitido ou `null`), `condominiumId` é obrigatório e
 *   `role` (default `RESIDENT`) vai para a membership
 *
 * As regras são validadas no DTO, não no service.
 */
export interface ICreateUserInput {
  name: string
  email: string
  password: string
  /** `null` = sem cargo global, o mesmo que omitir. */
  platformRole?: GlobalRole | null
  role?: CondominiumRole
  condominiumId?: string
  companyId?: string
  /** Área do prestador — obrigatória quando `platformRole = WORKER`. */
  trade?: ServiceArea
  phone?: string
}
