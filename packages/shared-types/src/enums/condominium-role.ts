/**
 * Roles de escopo por condomínio.
 *
 * Guardadas em `CondominiumMembership.role`, uma por vínculo. Nunca
 *esticar este enum para receber um `GlobalRole`: um `PLATFORM_ADMIN` numa
 * membership continua sendo administrador de plataforma, não do condomínio.
 */
export const CondominiumRole = {
  RESIDENT: 'RESIDENT',
  SYNDIC: 'SYNDIC',
} as const

export type CondominiumRole = (typeof CondominiumRole)[keyof typeof CondominiumRole]
