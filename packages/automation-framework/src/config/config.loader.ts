import * as dotenv from 'dotenv';
import { existsSync, mkdirSync } from 'fs';
import { resolve } from 'path';

export interface AutomationConfig {
  apiRoot: string;
  repoRoot: string;
  runId: string;
  workerId: string;
  prefix: string;
  emailPrefix: string;
  artifactDir: string;
  logDir: string;
  reportDir: string;
  logLevel: string;
  failFast: boolean;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function resolveWorkerId(): string {
  const raw = process.env.JEST_WORKER_ID?.trim();
  if (!raw || raw === '1') {
    return '1';
  }
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Escopa prefixos por worker Jest quando rodando em paralelo (`JEST_WORKER_ID > 1`)
 * para evitar que a limpeza/seed de um worker colida com outro no mesmo banco.
 */
export function scopePrefixForWorker(base: string, workerId: string): string {
  if (!workerId || workerId === '1') {
    return base;
  }
  const tag = `w${workerId}-`;
  if (base.includes(tag)) {
    return base;
  }
  return `${base}${tag}`;
}

function defaultApiRoot(): string {
  return resolve(__dirname, '../../../../apps/api');
}

function defaultRepoRoot(): string {
  return resolve(__dirname, '../../../..');
}

export function assertLoopbackUrl(name: string): URL {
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

  if (!LOOPBACK_HOSTS.has(url.hostname.toLowerCase())) {
    throw new Error(
      `${name} deve apontar para localhost nos testes e2e (recebido: ${url.hostname})`,
    );
  }

  return url;
}

export function assertAutomationEnvironment(): void {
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

  for (const name of [
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_JWT_SECRET',
  ]) {
    if (!process.env[name]) {
      throw new Error(`${name} não configurada para os testes e2e`);
    }
  }
}

export function loadAutomationConfig(
  options: { envDir?: string; generateRunId?: boolean; repoRoot?: string } = {},
): AutomationConfig {
  const apiRoot = options.envDir ?? defaultApiRoot();
  const repoRoot = options.repoRoot ?? defaultRepoRoot();
  const baseEnv = resolve(apiRoot, '.env');
  const testEnv = resolve(apiRoot, '.env.test');

  if (existsSync(baseEnv)) {
    dotenv.config({ path: baseEnv, quiet: true });
  }
  if (existsSync(testEnv)) {
    dotenv.config({ path: testEnv, override: true, quiet: true });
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

  const workerId = resolveWorkerId();

  if (options.generateRunId !== false) {
    const runId =
      process.env.E2E_RUN_ID ??
      `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    process.env.E2E_RUN_ID = runId;
    process.env.E2E_PREFIX = scopePrefixForWorker(
      process.env.E2E_PREFIX ?? `E2E-${runId}-`,
      workerId,
    );
    process.env.E2E_EMAIL_PREFIX = scopePrefixForWorker(
      process.env.E2E_EMAIL_PREFIX ?? `e2e-${runId}-`,
      workerId,
    );
  } else if (workerId !== '1') {
    process.env.E2E_PREFIX = scopePrefixForWorker(
      process.env.E2E_PREFIX ?? 'E2E-',
      workerId,
    );
    process.env.E2E_EMAIL_PREFIX = scopePrefixForWorker(
      process.env.E2E_EMAIL_PREFIX ?? 'e2e-',
      workerId,
    );
  }

  const runId = process.env.E2E_RUN_ID ?? 'manual';
  const prefix = scopePrefixForWorker(
    process.env.E2E_PREFIX ?? 'E2E-',
    workerId,
  );
  const emailPrefix = scopePrefixForWorker(
    process.env.E2E_EMAIL_PREFIX ?? 'e2e-',
    workerId,
  );
  const failFast =
    process.env.E2E_FAIL_FAST === 'true' || process.env.FAIL_FAST === 'true';
    process.env.E2E_PREFIX ??= `E2E-${runId}-`;
    process.env.E2E_EMAIL_PREFIX ??= `e2e-${runId}-`;
  }

  const runId = process.env.E2E_RUN_ID ?? 'manual';
  const artifactDir = resolve(
    process.env.ARTIFACT_DIR ?? resolve(repoRoot, 'artifacts'),
  );
  const logDir = resolve(artifactDir, 'logs');
  const reportDir = resolve(artifactDir, 'reports');
  mkdirSync(logDir, { recursive: true });
  mkdirSync(reportDir, { recursive: true });

  return {
    apiRoot,
    repoRoot,
    runId,
    workerId,
    prefix: process.env.E2E_PREFIX ?? 'E2E-',
    emailPrefix: process.env.E2E_EMAIL_PREFIX ?? 'e2e-',
    artifactDir,
    logDir,
    reportDir,
    logLevel: process.env.LOG_LEVEL ?? 'info',
    failFast,
  };
}
