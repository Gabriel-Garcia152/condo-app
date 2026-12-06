import newman from 'newman';
import dotenv from 'dotenv';
import { existsSync, mkdirSync } from 'fs';
import { spawn, spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(__dirname, '../..');
const repoRoot = resolve(apiRoot, '../..');

const baseEnv = resolve(apiRoot, '.env');
const testEnv = resolve(apiRoot, '.env.test');
if (existsSync(baseEnv)) dotenv.config({ path: baseEnv });
if (existsSync(testEnv)) dotenv.config({ path: testEnv, override: true });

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

function requireLocalUrl(name) {
  const raw = process.env[name];
  if (!raw) throw new Error(`${name} não configurada`);
  const url = new URL(raw);
  const loopback = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  if (!loopback.has(url.hostname.toLowerCase())) {
    throw new Error(`${name} deve apontar para localhost (recebido: ${url.hostname})`);
  }
  return url;
}

if (process.env.E2E_ALLOW_LOCAL_DB !== 'true') {
  throw new Error('Defina E2E_ALLOW_LOCAL_DB=true para executar o Newman contra o Supabase local');
}
requireLocalUrl('DATABASE_URL');
requireLocalUrl('SUPABASE_URL');

const runId =
  process.env.E2E_RUN_ID ??
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const prefix = process.env.E2E_PREFIX ?? `E2E-${runId}-`;
const emailPrefix = process.env.E2E_EMAIL_PREFIX ?? `e2e-${runId}-`;
process.env.E2E_RUN_ID = runId;
process.env.E2E_PREFIX = prefix;
process.env.E2E_EMAIL_PREFIX = emailPrefix;

const port = process.env.PORT;
const baseUrl = process.env.NEWMAN_BASE_URL ?? `http://127.0.0.1:${port}`;
const base = new URL(baseUrl);
const loopback = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
if (!loopback.has(base.hostname.toLowerCase())) {
  throw new Error(`NEWMAN_BASE_URL deve apontar para localhost (recebido: ${base.hostname})`);
}

const collectionPath = resolve(
  repoRoot,
  'docs/reference/api/condo-app.postman_collection.json',
);
const environmentPath = resolve(
  repoRoot,
  'docs/reference/api/condo-app.postman_environment.json',
);
const reportPath = resolve(apiRoot, 'newman-report.xml');
mkdirSync(dirname(reportPath), { recursive: true });

const envVar = [
  { key: 'baseUrl', value: baseUrl },
  { key: 'e2eRunId', value: runId },
  { key: 'e2ePrefix', value: prefix },
  { key: 'e2eEmailPrefix', value: emailPrefix },
  { key: 'e2ePassword', value: process.env.E2E_PASSWORD ?? 'SenhaE2e123' },
  { key: 'adminEmail', value: process.env.E2E_ADMIN_EMAIL ?? 'admin@condo.app' },
  { key: 'syndicEmail', value: process.env.E2E_SYNDIC_EMAIL ?? 'sindico@condo.app' },
  { key: 'residentEmail', value: process.env.E2E_RESIDENT_EMAIL ?? 'morador@condo.app' },
  { key: 'workerEmail', value: process.env.E2E_WORKER_EMAIL ?? 'prestador@condo.app' },
  { key: 'seedPassword', value: process.env.E2E_SEED_PASSWORD ?? 'SenhaSegura123' },
];

function readFolder(argv) {
  const flagIndex = argv.indexOf('--folder');
  if (flagIndex >= 0) {
    const value = argv[flagIndex + 1];
    if (!value || value.startsWith('--')) {
      throw new Error('--folder requer um nome de pasta');
    }
    return value;
  }

  const prefixed = argv.find((arg) => arg.startsWith('--folder='));
  if (prefixed) {
    const value = prefixed.slice('--folder='.length);
    if (!value) {
      throw new Error('--folder requer um nome de pasta');
    }
    return value;
  }

  return process.env.NEWMAN_FOLDER ?? 'E2E CRUD (Newman)';
}

const bail =
  process.argv.slice(2).includes('--bail') ||
  process.env.NEWMAN_BAIL === 'true' ||
  process.env.E2E_FAIL_FAST === 'true';
const folder = readFolder(process.argv.slice(2));
const folderProfile =
  folder === 'Health'
    ? { tier: 'smoke', speed: 'fast' }
    : { tier: 'regression', speed: 'slow' };
const tier = process.env.NEWMAN_TIER ?? folderProfile.tier;
const speed = process.env.NEWMAN_SPEED ?? folderProfile.speed;

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

async function isApiUp() {
  try {
    const response = await fetch(`${baseUrl}/health/live`);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForApi(timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isApiUp()) return;
    await sleep(500);
  }
  throw new Error(`API não respondeu em ${baseUrl}/health/live`);
}

function runNewman() {
  return new Promise((resolveRun, rejectRun) => {
    newman.run(
      {
        collection: collectionPath,
        environment: environmentPath,
        folder,
        envVar,
        bail,
        workingDir: repoRoot,
        timeoutRequest: 20000,
        reporters: ['cli', 'junit'],
        reporter: { junit: { export: reportPath } },
      },
      (error, summary) => {
        if (error) {
          rejectRun(error);
          return;
        }
        resolveRun(summary);
      },
    );
  });
}

function logNewmanSummary() {
  const cli = resolve(
    repoRoot,
    'packages/automation-framework/dist/cli/ingest-newman.js',
  );
  const result = spawnSync(
    process.execPath,
    [cli, reportPath, runId, folder, tier, speed],
    {
      cwd: repoRoot,
      env: process.env,
      stdio: 'inherit',
    },
  );
  if (result.status !== 0) {
    console.error('Não foi possível registrar o resumo Newman no log estruturado.');
  }
}

function runCleanup() {
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(command, ['run', 'test:e2e:cleanup'], {
    cwd: apiRoot,
    env: process.env,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    console.error('Cleanup via Prisma/Supabase falhou; verifique os dados E2E restantes.');
  }
}

let serverProcess;
let exitCode = 0;

try {
  if (await isApiUp()) {
    if (process.env.NEWMAN_REUSE_SERVER !== 'true') {
      throw new Error(
        `API já está rodando em ${baseUrl}. Pare-a ou use NEWMAN_REUSE_SERVER=true (com throttle relaxado).`,
      );
    }
  } else {
    serverProcess = spawn(process.execPath, [resolve(apiRoot, 'dist/src/main.js')], {
      cwd: apiRoot,
      env: process.env,
      stdio: 'inherit',
    });
    await waitForApi();
  }

  const summary = await runNewman();
  const failures = summary.run.failures ?? [];
  console.log(
    `Newman [${folder}]: ${summary.run.stats.requests.total} requests, ${failures.length} falhas, relatório em ${reportPath}`,
  );
  if (failures.length > 0) {
    for (const failure of failures) {
      const error = failure.error;
      console.error(`${failure.source?.name ?? 'request'}: ${error?.message ?? error}`);
    }
    exitCode = 1;
  }
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  logNewmanSummary();
  runCleanup();
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill('SIGTERM');
  }
}

process.exitCode = exitCode;
