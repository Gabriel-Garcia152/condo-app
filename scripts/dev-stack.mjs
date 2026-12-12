#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(rootDir, 'observability/.env');
const composeArgs = [
  'compose',
  '--env-file',
  envFile,
  '-f',
  'docker-compose.homolog.yaml',
  '-f',
  'docker-compose.observability.yaml',
];
const action = process.argv[2];

if (action !== 'up' && action !== 'down') {
  console.error('Uso: node scripts/dev-stack.mjs <up|down>');
  process.exit(2);
}

if (action === 'up') {
  if (!existsSync(envFile)) {
    console.error(
      'Arquivo observability/.env ausente. Copie observability/.env.example e preencha METRICS_TOKEN e GRAFANA_ADMIN_PASSWORD.',
    );
    process.exit(2);
  }

  const supabase = run('npx', ['supabase', 'start']);
  if (supabase !== 0) process.exit(supabase);

  const compose = run('docker', [
    ...composeArgs,
    'up',
    '-d',
    'api',
    'prometheus',
    'grafana',
  ]);
  process.exit(compose);
}

const compose = run('docker', [...composeArgs, 'down']);
const supabase = run('npx', ['supabase', 'stop']);
process.exit(compose !== 0 ? compose : supabase);

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: 'inherit',
  });
  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}
