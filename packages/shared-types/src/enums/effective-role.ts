import type { GlobalRole } from './global-role.js'
import type { CondominiumRole } from './condominium-role.js'

/**
 * A role que vale agora para o usuário, resolvida a partir de dois eixos
 * disjuntos. Substitui o antigo `UserRole`, que misturava os dois escopos
 * num enum só.
 *
 * Precedência (ver `docs/plans/MULTI_CONDOMINIUM_PLAN.md` §2):
 * `platformRole ?? membershipAtiva?.role`. O `platformRole` vence porque
 * quem tem role global não pode ser rebaixado a um condomínio.
 */
export type EffectiveRole = GlobalRole | CondominiumRole
