import { spawnSync } from 'child_process';
import { existsSync, readFileSync, rmSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const reporters = ['text-summary', 'json-summary', 'lcov'];
const metrics = [
  ['Statements', 'statements'],
  ['Branches', 'branches'],
  ['Functions', 'functions'],
  ['Lines', 'lines'],
];
const targets = [
  {
    label: 'Backend',
    workspace: '@condo-app/api',
    summary: 'apps/api/coverage/coverage-summary.json',
  },
  {
    label: 'Frontend',
    workspace: 'web',
    summary: 'apps/web/coverage/coverage-summary.json',
  },
];

function readTotal(relativePath) {
  const path = resolve(repoRoot, relativePath);
  if (!existsSync(path)) {
    throw new Error(`Resumo de cobertura não encontrado: ${relativePath}`);
  }
  return JSON.parse(readFileSync(path, 'utf8')).total;
}

function merge(totals) {
  return Object.fromEntries(
    metrics.map(([, key]) => {
      const covered = totals.reduce(
        (sum, total) => sum + total[key].covered,
        0,
      );
      const count = totals.reduce((sum, total) => sum + total[key].total, 0);
      return [key, { covered, total: count }];
    }),
  );
}

function format(metric) {
  const pct = metric.total === 0 ? 0 : (metric.covered / metric.total) * 100;
  return `${pct.toFixed(2).replace('.', ',')}% (${metric.covered}/${metric.total})`;
}

function row(label, total) {
  const cells = metrics.map(([, key]) => format(total[key]).padEnd(20));
  return `| ${label.padEnd(10)} | ${cells.join(' | ')} |`;
}

function header(label) {
  const cells = metrics.map(([name]) => name.padEnd(20));
  return `| ${label.padEnd(10)} | ${cells.join(' | ')} |`;
}

function separator() {
  return `| ${'-'.repeat(10)} | ${metrics.map(() => '-'.repeat(20)).join(' | ')} |`;
}

const collected = [];

for (const target of targets) {
  const summaryPath = resolve(repoRoot, target.summary);
  rmSync(summaryPath, { force: true });

  const args = [
    'run',
    '-w',
    target.workspace,
    'test:cov',
    '--',
    ...reporters.map((reporter) => `--coverageReporters=${reporter}`),
  ];

  console.log(`\n> Cobertura ${target.label} (${target.workspace})\n`);
  const result = spawnSync(npm, args, { cwd: repoRoot, stdio: 'inherit' });
  if (result.error) {
    console.error(
      `Falha ao executar cobertura do ${target.label}: ${result.error.message}`,
    );
    process.exitCode = 1;
    continue;
  }
  if (result.status !== 0) {
    console.error(
      `Cobertura do ${target.label} falhou com código ${result.status ?? result.signal}.`,
    );
    process.exitCode = 1;
    continue;
  }

  try {
    collected.push({ label: target.label, total: readTotal(target.summary) });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (collected.length > 0) {
  const total = merge(collected.map((item) => item.total));
  console.log('\nResumo consolidado — frontend + backend');
  console.log(header('Alvo'));
  console.log(separator());
  for (const item of collected) {
    console.log(row(item.label, item.total));
  }
  console.log(row('Total', total));
  console.log(
    '\nHTML: apps/api/coverage/lcov-report/index.html e apps/web/coverage/lcov-report/index.html',
  );
}
