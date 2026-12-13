import { resolve } from 'path';

/**
 * Usuários criados por `apps/api/prisma/seed.ts`. Cada perfil tem um arquivo
 * de `storageState` gerado pelo projeto "setup" (tests/auth.setup.ts).
 *
 * - resident: morador aprovado no Residencial Villa Verde
 * - syndic: síndico do Residencial Villa Verde
 * - admin: PLATFORM_ADMIN (sem vínculo de condomínio)
 * - painter: prestador; usado só no teste de perfil, para que a troca de nome
 *   não interfira nos testes que verificam o nome dos outros usuários
 */
export const users = {
  resident: { email: 'morador@condo.app', name: 'Morador Demo' },
  syndic: { email: 'sindico@condo.app', name: 'Síndico Demo' },
  admin: { email: 'admin@condo.app', name: 'Administrador Demo' },
  painter: { email: 'pintor@condo.app', name: 'Pintor Demo' },
} as const;

export type Persona = keyof typeof users;

export function storageStatePath(persona: Persona): string {
  return resolve(__dirname, '..', '.auth', `${persona}.json`);
}

/** Condomínio do morador e do síndico no seed. */
export const seedCondominium = 'Residencial Villa Verde';
