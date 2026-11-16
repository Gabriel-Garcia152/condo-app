import * as dotenv from 'dotenv';
import { existsSync } from 'fs';
import { resolve } from 'path';

const apiRoot = resolve(__dirname, '..');

export const SEED_PASSWORD = 'SenhaSegura123';

export const SEED_USERS = {
  admin: 'admin@condo.app',
  syndic: 'sindico@condo.app',
  resident: 'morador@condo.app',
  pending: 'pendente@condo.app',
  worker: 'prestador@condo.app',
  electrician: 'eletricista@condo.app',
  painter: 'pintor@condo.app',
} as const;

function assertLoopbackUrl(name: string): URL {
  const raw = process.env[name];
  if (!raw) {
    throw new Error(`${name} não configurada para os testes e2e`);
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${name} inválida: "${raw}"`);
  }

  const loopbackHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  if (!loopbackHosts.has(url.hostname.toLowerCase())) {
    throw new Error(
      `${name} deve apontar para localhost nos testes e2e (recebido: ${url.hostname})`,
    );
  }

  return url;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} não configurada para os testes e2e`);
  }
  return value;
}

export function loadE2eEnv(options: { generateRunId?: boolean } = {}): void {
  const baseEnv = resolve(apiRoot, '.env');
  const testEnv = resolve(apiRoot, '.env.test');

  if (existsSync(baseEnv)) {
    dotenv.config({ path: baseEnv });
  }
  if (existsSync(testEnv)) {
    dotenv.config({ path: testEnv, override: true });
  }

  process.env.NODE_ENV = 'test';
  process.env.PORT = process.env.E2E_API_PORT ?? '3100';
  process.env.STORAGE_DRIVER = 'local';
  process.env.SWAGGER_ENABLED = 'false';
  process.env.CORS_ORIGIN = `http://localhost:${process.env.PORT}`;
  process.env.UPLOAD_DIR ??= './uploads';
  process.env.LOCAL_PUBLIC_URL = `http://localhost:${process.env.PORT}/uploads`;
  process.env.THROTTLE_SHORT_TTL_MS = '1000';
  process.env.THROTTLE_SHORT_LIMIT = '10000';
  process.env.THROTTLE_LONG_TTL_MS = '60000';
  process.env.THROTTLE_LONG_LIMIT = '100000';

  if (options.generateRunId !== false) {
    const runId =
      process.env.E2E_RUN_ID ??
      `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    process.env.E2E_RUN_ID = runId;
    process.env.E2E_PREFIX ??= `E2E-${runId}-`;
    process.env.E2E_EMAIL_PREFIX ??= `e2e-${runId}-`;
  }
}

export function assertE2eEnvironment(): void {
  if (process.env.E2E_ALLOW_LOCAL_DB !== 'true') {
    throw new Error(
      'Defina E2E_ALLOW_LOCAL_DB=true para permitir testes e2e no Supabase local',
    );
  }

  assertLoopbackUrl('DATABASE_URL');
  const supabaseUrl = assertLoopbackUrl('SUPABASE_URL');
  if (supabaseUrl.protocol !== 'http:') {
    throw new Error('SUPABASE_URL local deve usar http:// nos testes e2e');
  }

  requireEnv('SUPABASE_ANON_KEY');
  requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  requireEnv('SUPABASE_JWT_SECRET');
}

export function getE2ePrefix(): string {
  return process.env.E2E_PREFIX ?? 'E2E-';
}

export function getE2eEmailPrefix(): string {
  return process.env.E2E_EMAIL_PREFIX ?? 'e2e-';
}
