import { existsSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { basename, resolve } from 'path';
import {
  parseNewmanSummary,
  type NewmanSummary,
} from '../adapters/newman-reporter';
import { isTestSpeed, isTestTier } from './test-profile';
import type { TestSpeed, TestTier } from './test-profile';

interface JestAssertion {
  fullName?: string;
  status?: string;
  duration?: number;
  failureMessages?: string[];
}

interface JestReport {
  numTotalTests?: number;
  numPassedTests?: number;
  numFailedTests?: number;
  testResults?: Array<{
    name?: string;
    assertionResults?: JestAssertion[];
  }>;
}

export interface JestSummary {
  tests: number;
  passed: number;
  failed: number;
  durationMs: number;
  failures: string[];
}

export interface TierSummary {
  jestTests: number;
  jestPassed: number;
  jestFailed: number;
  jestDurationMs: number;
  newmanRequests: number;
  newmanFailures: number;
  newmanDurationMs: number;
}

export interface CoverageMetric {
  total: number;
  covered: number;
  pct: number;
}

export interface CoverageSummary {
  statements: CoverageMetric;
  branches: CoverageMetric;
  functions: CoverageMetric;
  lines: CoverageMetric;
}

export interface ReportInput {
  runId: string;
  logDir: string;
  reportDir: string;
  junitPath?: string;
  jestJsonPaths?: string[];
  coverageJsonPath?: string;
}

export interface ReportSummary {
  runId: string;
  generatedAt: string;
  events: Record<string, number>;
  jest: JestSummary;
  jestByTier: Record<string, JestSummary>;
  newman: NewmanSummary | undefined;
  coverage: CoverageSummary | undefined;
  tiers: Record<string, TierSummary>;
  failures: string[];
}

interface NewmanProfile {
  folder?: string;
  tier?: TestTier;
  speed?: TestSpeed;
}

const emptyJestSummary = (): JestSummary => ({
  tests: 0,
  passed: 0,
  failed: 0,
  durationMs: 0,
  failures: [],
});

const emptyTierSummary = (): TierSummary => ({
  jestTests: 0,
  jestPassed: 0,
  jestFailed: 0,
  jestDurationMs: 0,
  newmanRequests: 0,
  newmanFailures: 0,
  newmanDurationMs: 0,
});

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tierFromJestPath(path: string): TestTier {
  const name = basename(path);
  if (name.includes('smoke')) {
    return 'smoke';
  }
  return 'regression';
}

export class ReportManager {
  generate(input: ReportInput): {
    jsonPath: string;
    htmlPath: string;
    summary: ReportSummary;
  } {
    const { events, newmanProfile } = this.readLogsForRun(
      input.logDir,
      input.runId,
    );
    const jest = this.readJest(input.jestJsonPaths ?? []);
    const newman =
      input.junitPath && existsSync(input.junitPath)
        ? parseNewmanSummary(
            readFileSync(input.junitPath, 'utf8'),
            newmanProfile.folder ?? 'collection',
            newmanProfile.tier ?? 'regression',
            newmanProfile.speed ?? 'slow',
          )
        : undefined;

    const failures = [...jest.total.failures];
    if (newman && newman.failures + newman.errors > 0) {
      failures.push(
        `Newman: ${newman.failures + newman.errors} falha(s) em ${newman.tests} requisições`,
      );
    }

    const summary: ReportSummary = {
      runId: input.runId,
      generatedAt: new Date().toISOString(),
      events,
      jest: jest.total,
      jestByTier: jest.byTier,
      newman,
      coverage: this.readCoverage(input.coverageJsonPath),
      tiers: this.buildTiers(jest.byTier, newman),
      failures,
    };

    const jsonPath = resolve(input.reportDir, `run-${input.runId}.json`);
    const htmlPath = resolve(input.reportDir, `run-${input.runId}.html`);
    writeFileSync(jsonPath, JSON.stringify(summary, null, 2));
    writeFileSync(htmlPath, this.renderHtml(summary));
    writeFileSync(
      resolve(input.reportDir, 'index.html'),
      this.renderHtml(summary),
    );

    return { jsonPath, htmlPath, summary };
  }

  private readLogsForRun(
    logDir: string,
    runId: string,
  ): {
    events: Record<string, number>;
    newmanProfile: NewmanProfile;
  } {
    const events: Record<string, number> = {};
    const newmanProfile: NewmanProfile = {};
    if (!existsSync(logDir)) {
      return { events, newmanProfile };
    }

    const baseName = `run-${runId}.jsonl`;
    const workerPrefix = `run-${runId}-w`;
    const files = readdirSync(logDir)
      .filter(
        (file) =>
          file === baseName ||
          (file.startsWith(workerPrefix) && file.endsWith('.jsonl')),
      )
      .sort();

    for (const file of files) {
      const parsed = this.readLog(resolve(logDir, file));
      for (const [key, count] of Object.entries(parsed.events)) {
        events[key] = (events[key] ?? 0) + count;
      }
      if (parsed.newmanProfile.folder) {
        newmanProfile.folder = parsed.newmanProfile.folder;
      }
      if (parsed.newmanProfile.tier) {
        newmanProfile.tier = parsed.newmanProfile.tier;
      }
      if (parsed.newmanProfile.speed) {
        newmanProfile.speed = parsed.newmanProfile.speed;
      }
    }

    return { events, newmanProfile };
  }

  private readLog(logPath: string): {
    events: Record<string, number>;
    newmanProfile: NewmanProfile;
  } {
    const events: Record<string, number> = {};
    const newmanProfile: NewmanProfile = {};
    if (!existsSync(logPath)) {
      return { events, newmanProfile };
    }

    for (const line of readFileSync(logPath, 'utf8').split('\n')) {
      if (!line.trim()) {
        continue;
      }
      try {
        const entry = JSON.parse(line) as {
          event?: string;
          folder?: string;
          tier?: string;
          speed?: string;
        };
        const key = entry.event ?? 'unknown';
        events[key] = (events[key] ?? 0) + 1;
        if (key === 'newman.summary') {
          if (entry.folder) {
            newmanProfile.folder = entry.folder;
          }
          if (entry.tier && isTestTier(entry.tier)) {
            newmanProfile.tier = entry.tier;
          }
          if (entry.speed && isTestSpeed(entry.speed)) {
            newmanProfile.speed = entry.speed;
          }
        }
      } catch {
        events.invalid = (events.invalid ?? 0) + 1;
      }
    }

    return { events, newmanProfile };
  }

  private readJest(paths: string[]): {
    total: JestSummary;
    byTier: Record<string, JestSummary>;
  } {
    const total = emptyJestSummary();
    const byTier: Record<string, JestSummary> = {};

    for (const path of paths) {
      if (!existsSync(path)) {
        continue;
      }

      const report = JSON.parse(readFileSync(path, 'utf8')) as JestReport;
      const failures: string[] = [];
      let durationMs = 0;
      for (const suite of report.testResults ?? []) {
        for (const assertion of suite.assertionResults ?? []) {
          durationMs += assertion.duration ?? 0;
          if (assertion.status === 'failed') {
            failures.push(
              `${suite.name ?? 'suite'} :: ${assertion.fullName ?? 'teste sem nome'}`,
            );
          }
        }
      }

      const summary: JestSummary = {
        tests: report.numTotalTests ?? 0,
        passed: report.numPassedTests ?? 0,
        failed: report.numFailedTests ?? 0,
        durationMs,
        failures,
      };
      total.tests += summary.tests;
      total.passed += summary.passed;
      total.failed += summary.failed;
      total.durationMs += summary.durationMs;
      total.failures.push(...summary.failures);

      const tier = tierFromJestPath(path);
      const current = byTier[tier] ?? emptyJestSummary();
      current.tests += summary.tests;
      current.passed += summary.passed;
      current.failed += summary.failed;
      current.durationMs += summary.durationMs;
      current.failures.push(...summary.failures);
      byTier[tier] = current;
    }

    return { total, byTier };
  }

  private readCoverage(path: string | undefined): CoverageSummary | undefined {
    if (!path || !existsSync(path)) {
      return undefined;
    }

    const report = JSON.parse(readFileSync(path, 'utf8')) as {
      total?: Partial<CoverageSummary>;
    };
    const total = report.total;
    if (!total) {
      return undefined;
    }

    const metric = (name: keyof CoverageSummary): CoverageMetric =>
      total[name] ?? { total: 0, covered: 0, pct: 0 };

    return {
      statements: metric('statements'),
      branches: metric('branches'),
      functions: metric('functions'),
      lines: metric('lines'),
    };
  }

  private buildTiers(
    jestByTier: Record<string, JestSummary>,
    newman: NewmanSummary | undefined,
  ): Record<string, TierSummary> {
    const tiers: Record<string, TierSummary> = {};
    for (const [tier, jest] of Object.entries(jestByTier)) {
      const current = tiers[tier] ?? emptyTierSummary();
      current.jestTests = jest.tests;
      current.jestPassed = jest.passed;
      current.jestFailed = jest.failed;
      current.jestDurationMs = jest.durationMs;
      tiers[tier] = current;
    }

    if (newman) {
      const current = tiers[newman.tier] ?? emptyTierSummary();
      current.newmanRequests = newman.tests;
      current.newmanFailures = newman.failures + newman.errors;
      current.newmanDurationMs = Math.round(newman.time * 1000);
      tiers[newman.tier] = current;
    }

    return tiers;
  }

  private renderHtml(summary: ReportSummary): string {
    const rows = Object.entries(summary.events)
      .map(
        ([key, value]) =>
          `<tr><td>${escapeHtml(key)}</td><td>${value}</td></tr>`,
      )
      .join('');
    const tierRows = Object.entries(summary.tiers)
      .map(
        ([tier, values]) =>
          `<tr><td>${escapeHtml(tier)}</td><td>${values.jestTests}</td><td>${values.jestFailed}</td><td>${values.newmanRequests}</td><td>${values.newmanFailures}</td><td>${values.jestDurationMs + values.newmanDurationMs} ms</td></tr>`,
      )
      .join('');
    const failureRows = summary.failures.length
      ? summary.failures
          .map((failure) => `<li>${escapeHtml(failure)}</li>`)
          .join('')
      : '<li>Nenhuma falha registrada</li>';
    const coverageRows = summary.coverage
      ? `<h2>Cobertura unitária da API</h2>
  <table>
  <tr><th>Métrica</th><th>Cobertas</th><th>Total</th><th>Percentual</th></tr>
  ${(
    [
      ['Statements', summary.coverage.statements],
      ['Branches', summary.coverage.branches],
      ['Functions', summary.coverage.functions],
      ['Lines', summary.coverage.lines],
    ] as Array<[string, CoverageMetric]>
  )
    .map(
      ([name, value]) =>
        `<tr><td>${name}</td><td>${value.covered}</td><td>${value.total}</td><td>${value.pct}%</td></tr>`,
    )
    .join('')}
  </table>`
      : '';

    return `<!doctype html>
 <html lang="pt-BR">
 <head><meta charset="utf-8"><title>Relatório de testes ${escapeHtml(summary.runId)}</title></head>
 <body>
 <h1>Relatório de testes</h1>
 <p>Run: <strong>${escapeHtml(summary.runId)}</strong> — ${escapeHtml(summary.generatedAt)}</p>
 <h2>Resumo</h2>
 <table>
 <tr><th>Métrica</th><th>Valor</th></tr>
 <tr><td>Testes Jest e2e</td><td>${summary.jest.tests}</td></tr>
 <tr><td>Passaram</td><td>${summary.jest.passed}</td></tr>
 <tr><td>Falharam</td><td>${summary.jest.failed}</td></tr>
 <tr><td>Requisições Newman</td><td>${summary.newman?.tests ?? 0}</td></tr>
  <tr><td>Falhas Newman</td><td>${(summary.newman?.failures ?? 0) + (summary.newman?.errors ?? 0)}</td></tr>
  </table>
  ${coverageRows}
  <h2>Por criticidade</h2>
 <table>
 <tr><th>Tier</th><th>Testes Jest</th><th>Falhas Jest</th><th>Requests Newman</th><th>Falhas Newman</th><th>Duração</th></tr>${tierRows}
 </table>
 <h2>Eventos de log</h2>
 <table><tr><th>Evento</th><th>Quantidade</th></tr>${rows}</table>
 <h2>Falhas</h2><ul>${failureRows}</ul>
 </body>
 </html>`;
  }
}
