/**
 * Roles de escopo global (não pertencem a um condomínio).
 *
 * Guardadas em `User.platformRole`, que é nullable: `null` significa que
 * a pessoa é um morador/síndico comum e a role vem da membership ativa.
 */
export const GlobalRole = {
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
  WORKER: 'WORKER',
} as const

export type GlobalRole = (typeof GlobalRole)[keyof typeof GlobalRole]
