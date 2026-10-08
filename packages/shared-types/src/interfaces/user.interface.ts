import type { EffectiveRole } from '../enums/effective-role.js'
import type { GlobalRole } from '../enums/global-role.js'
import type { CondominiumRole } from '../enums/condominium-role.js'
import type { MembershipStatus } from '../enums/membership-status.js'
import type { ServiceArea } from '../enums/service-area.js'

/**
 * Resumo de um vínculo, usado pelo switcher de condomínio.
 */
export interface IUserMembershipSummary {
  condominiumId: string
  condominiumName: string
  role: CondominiumRole
  status: MembershipStatus
}

export interface IUser {
  id: string
  name: string
  email: string
  /** Role efetiva: `platformRole` se houver, senão a da membership ativa. */
  role: EffectiveRole
  /** Presente só para quem tem role global. `null` = morador/síndico. */
  platformRole?: GlobalRole | null
  condominiumId: string | null
  membershipStatus?: MembershipStatus
  /** Vínculos aprovados, para o switcher. */
  memberships?: IUserMembershipSummary[]
  /**
   * Todos os vínculos, inclusive `PENDING`/`REJECTED`. Só a rota de
   * administração preenche: no contexto do próprio usuário, `memberships` já
   * é a lista de aprovados, e misturar os dois quebraria o seletor — que
   * offers condomínios onde a pessoa ainda não entrou.
   */
  membershipsWithStatus?: IUserMembershipSummary[]
  /** Prestador: vínculo de empresa ativo (área + média vivem na relação). */
  companyId?: string
  companyName?: string
  trade?: ServiceArea | null
  ratingAvg?: number | null
  ratingCount?: number
  phone?: string | null
  avatarUrl?: string | null
  isActive?: boolean
}
