import type { GlobalRole } from '../enums/global-role.js'
import type { CondominiumRole } from '../enums/condominium-role.js'
import type { ServiceArea } from '../enums/service-area.js'

/**
 * `platformRole` edita `User.platformRole` (só `PLATFORM_ADMIN`/`WORKER`).
 * `null` limpa o cargo global e devolve a pessoa para o mundo dos vínculos de
 * condomínio — é o que a tela de permissões usa para rebaixar um admin.
 * `role` edita a membership ativa do usuário.
 */
export interface IUpdateUserInput {
  name?: string
  email?: string
  password?: string
  platformRole?: GlobalRole | null
  role?: CondominiumRole
  condominiumId?: string | null
  companyId?: string | null
  /** Área do prestador (vínculo de empresa ativo). */
  trade?: ServiceArea
  phone?: string | null
  /** `false` desativa o acesso sem apagar o histórico. */
  isActive?: boolean
}
