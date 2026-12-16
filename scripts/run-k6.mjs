#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCENARIOS = new Set(['smoke', 'load', 'stress', 'soak']);
const K6_IMAGE = process.env.K6_IMAGE ?? 'grafana/k6:2.4.0';
const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const scriptsDir = path.join(rootDir, 'tests/load/k6');
const reportsRoot = path.join(rootDir, 'artifacts/reports/k6');

const scenario = process.argv[2];

if (!scenario || !SCENARIOS.has(scenario)) {
  console.error(`Uso: node scripts/run-k6.mjs <${[...SCENARIOS].join('|')}>`);
  process.exit(2);
}

const email = process.env.LOAD_TEST_EMAIL;
const password = process.env.LOAD_TEST_PASSWORD;

if (!email || !password) {
  console.error('Defina LOAD_TEST_EMAIL e LOAD_TEST_PASSWORD.');
  process.exit(2);
}

const testId =
  process.env.TEST_ID?.trim() ||
  `${scenario}-${new Date().toISOString().replace(/[:.]/g, '-')}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
const safeTestId =
  testId.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^[.-]+/, '') || 'run';
const summaryDirHost = path.join(reportsRoot, safeTestId);
mkdirSync(summaryDirHost, { recursive: true });

const localK6 = process.env.K6_BIN ?? 'k6';
const hasLocalK6 =
  spawnSync(localK6, ['version'], { stdio: 'ignore' }).status === 0;
const summaryDir = hasLocalK6
  ? summaryDirHost
  : path.posix.join('/reports', safeTestId);

const network =
  process.env.K6_DOCKER_NETWORK ??
  (process.platform === 'linux' ? 'host' : 'default');
const defaultBaseUrl =
  network === 'host'
    ? 'http://localhost:3000'
    : 'http://host.docker.internal:3000';
const baseUrl = process.env.BASE_URL ?? defaultBaseUrl;
const remoteWriteUrl =
  process.env.K6_PROMETHEUS_RW_SERVER_URL ??
  (network === 'host'
    ? 'http://localhost:9090/api/v1/write'
    : 'http://host.docker.internal:9090/api/v1/write');

const env = compactEnv({
  ...process.env,
  BASE_URL: baseUrl,
  TEST_ID: safeTestId,
  SUMMARY_DIR: summaryDir,
  LOAD_TEST_EMAIL: email,
  LOAD_TEST_PASSWORD: password,
  K6_PROMETHEUS_RW_SERVER_URL: remoteWriteUrl,
  K6_PROMETHEUS_RW_TREND_STATS: 'p(50),p(95),p(99)',
});

const k6Args = ['run'];
if (process.env.K6_NO_PROMETHEUS !== 'true') {
  k6Args.push('--out', 'experimental-prometheus-rw');
}
k6Args.push('--tag', `testid=${safeTestId}`);

let command;
let args;

if (hasLocalK6) {
  command = localK6;
  args = [...k6Args, path.join(scriptsDir, 'scenarios', `${scenario}.ts`)];
} else {
  command = 'docker';
  args = ['run', '--rm', '--network', network];

  if (network !== 'host') {
    args.push('--add-host', 'host.docker.internal:host-gateway');
  }

  if (
    typeof process.getuid === 'function' &&
    typeof process.getgid === 'function'
  ) {
    args.push('--user', `${process.getuid()}:${process.getgid()}`);
  }

  args.push('-v', `${scriptsDir}:/scripts:ro`, '-v', `${reportsRoot}:/reports`);

  for (const key of Object.keys(env)) {
    if (
      key.startsWith('LOAD_TEST_') ||
      key === 'BASE_URL' ||
      key === 'TEST_ID' ||
      key === 'SUMMARY_DIR' ||
      key.startsWith('K6_')
    ) {
      args.push('-e', key);
    }
  }

  args.push(K6_IMAGE, ...k6Args, `/scripts/scenarios/${scenario}.ts`);
}

console.log(
  `k6 ${scenario} | testid=${safeTestId} | base=${baseUrl} | prometheus=${
    process.env.K6_NO_PROMETHEUS === 'true' ? 'off' : remoteWriteUrl
  }`,
);
console.log(`Relatório: ${summaryDirHost}`);

const result = spawnSync(command, args, {
  stdio: 'inherit',
  env,
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);

function compactEnv(values) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => typeof value === 'string'),
  );
}
