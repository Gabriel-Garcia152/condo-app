import * as dotenv from 'dotenv';
import { resolve } from 'path';

/**
 * Configuração única dos testes E2E do front.
 *
 * Lê `e2e/.env` (ignorado pelo git) e aplica valores padrão. Nada de senha ou
 * token fica no código: a senha dos usuários do seed vem de `E2E_PASSWORD`.
 */
dotenv.config({ path: resolve(__dirname, '..', '.env'), quiet: true });

function port(name: string, fallback: number): number {
  const raw = process.env[name];
  const value = raw ? Number(raw) : fallback;
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} inválida: "${raw}"`);
  }
  return value;
}

const apiPort = port('E2E_API_PORT', 3100);
const webPort = port('E2E_WEB_PORT', 3101);

export const env = {
  isCI: !!process.env.CI,
  apiPort,
  webPort,
  apiUrl: `http://localhost:${apiPort}`,
  /** Quando definida, o Playwright não sobe servidores e testa esta URL. */
  externalBaseUrl: process.env.E2E_BASE_URL,
  baseUrl: process.env.E2E_BASE_URL ?? `http://localhost:${webPort}`,
};

/**
 * Identificador desta execução. Entra no título das solicitações e nos
 * e-mails criados pelos testes, no mesmo formato de prefixo dos E2E da API
 * (`E2E-<runId>-` / `e2e-<runId>-`), então `npm run test:e2e:cleanup` também
 * remove qualquer sobra.
 */
export const runId =
  process.env.E2E_RUN_ID ??
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
process.env.E2E_RUN_ID = runId;

/** Senha dos usuários do seed. Lida só quando um teste precisa logar. */
export function seedPassword(): string {
  const password = process.env.E2E_PASSWORD;
  if (!password) {
    throw new Error(
      'Defina E2E_PASSWORD (veja e2e/.env.example) com a senha dos usuários do seed.',
    );
  }
  return password;
}
