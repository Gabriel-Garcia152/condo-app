import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import {
  parseNewmanSummary,
  type NewmanSummary,
} from '../adapters/newman-reporter';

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

export interface ReportInput {
  runId: string;
  logDir: string;
  reportDir: string;
  junitPath?: string;
  jestJsonPath?: string;
}

export interface ReportSummary {
  runId: string;
  generatedAt: string;
  events: Record<string, number>;
  jest: {
    tests: number;
    passed: number;
    failed: number;
    failures: string[];
  };
  newman: NewmanSummary | undefined;
  failures: string[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class ReportManager {
  generate(input: ReportInput): {
    jsonPath: string;
    htmlPath: string;
    summary: ReportSummary;
  } {
    const logPath = resolve(input.logDir, `run-${input.runId}.jsonl`);
    const events = this.countEvents(logPath);
    const jest = this.readJest(input.jestJsonPath);
    const newman =
      input.junitPath && existsSync(input.junitPath)
        ? parseNewmanSummary(readFileSync(input.junitPath, 'utf8'))
        : undefined;

    const failures = [...jest.failures];
    if (newman && newman.failures + newman.errors > 0) {
      failures.push(
        `Newman: ${newman.failures + newman.errors} falha(s) em ${newman.tests} requisições`,
      );
    }

    const summary: ReportSummary = {
      runId: input.runId,
      generatedAt: new Date().toISOString(),
      events,
      jest,
      newman,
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

  private countEvents(logPath: string): Record<string, number> {
    if (!existsSync(logPath)) {
      return {};
    }
    const events: Record<string, number> = {};
    for (const line of readFileSync(logPath, 'utf8').split('\n')) {
      if (!line.trim()) {
        continue;
      }
      try {
        const entry = JSON.parse(line) as { event?: string };
        const key = entry.event ?? 'unknown';
        events[key] = (events[key] ?? 0) + 1;
      } catch {
        events.invalid = (events.invalid ?? 0) + 1;
      }
    }
    return events;
  }

  private readJest(path?: string): ReportSummary['jest'] {
    const empty = { tests: 0, passed: 0, failed: 0, failures: [] as string[] };
    if (!path || !existsSync(path)) {
      return empty;
    }

    const report = JSON.parse(readFileSync(path, 'utf8')) as JestReport;
    const failures: string[] = [];
    for (const suite of report.testResults ?? []) {
      for (const assertion of suite.assertionResults ?? []) {
        if (assertion.status === 'failed') {
          failures.push(
            `${suite.name ?? 'suite'} :: ${assertion.fullName ?? 'teste sem nome'}`,
          );
        }
      }
    }

    return {
      tests: report.numTotalTests ?? 0,
      passed: report.numPassedTests ?? 0,
      failed: report.numFailedTests ?? 0,
      failures,
    };
  }

  private renderHtml(summary: ReportSummary): string {
    const rows = Object.entries(summary.events)
      .map(
        ([key, value]) =>
          `<tr><td>${escapeHtml(key)}</td><td>${value}</td></tr>`,
      )
      .join('');
    const failureRows = summary.failures.length
      ? summary.failures
          .map((failure) => `<li>${escapeHtml(failure)}</li>`)
          .join('')
      : '<li>Nenhuma falha registrada</li>';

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
<h2>Eventos de log</h2>
<table><tr><th>Evento</th><th>Quantidade</th></tr>${rows}</table>
<h2>Falhas</h2><ul>${failureRows}</ul>
</body>
</html>`;
  }
}
