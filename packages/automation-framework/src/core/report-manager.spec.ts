import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { ReportManager } from './report-manager';

describe('ReportManager', () => {
  let root: string;
  let logDir: string;
  let reportDir: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'condo-report-'));
    logDir = join(root, 'logs');
    reportDir = join(root, 'reports');
    mkdirSync(logDir, { recursive: true });
    mkdirSync(reportDir, { recursive: true });
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('consolida logs, Jest e Newman em HTML e JSON', () => {
    writeFileSync(
      join(logDir, 'run-r1.jsonl'),
      `${JSON.stringify({ event: 'request' })}\n${JSON.stringify({ event: 'response' })}\n`,
    );
    writeFileSync(
      join(reportDir, 'jest-e2e.json'),
      JSON.stringify({
        numTotalTests: 2,
        numPassedTests: 1,
        numFailedTests: 1,
        testResults: [
          {
            name: 'auth.e2e-spec.ts',
            assertionResults: [
              {
                fullName: 'falha',
                status: 'failed',
                failureMessages: ['erro'],
              },
            ],
          },
        ],
      }),
    );
    writeFileSync(
      join(reportDir, 'jest-e2e-smoke.json'),
      JSON.stringify({
        numTotalTests: 1,
        numPassedTests: 1,
        numFailedTests: 0,
        testResults: [
          {
            name: 'health.smoke.e2e-spec.ts',
            assertionResults: [
              { fullName: 'liveness', status: 'passed', duration: 12 },
            ],
          },
        ],
      }),
    );
    writeFileSync(
      join(root, 'newman.xml'),
      '<testsuites tests="10" failures="1" errors="0"><testsuite name="a" /></testsuites>',
    );

    const result = new ReportManager().generate({
      runId: 'r1',
      logDir,
      reportDir,
      jestJsonPaths: [
        join(reportDir, 'jest-e2e.json'),
        join(reportDir, 'jest-e2e-smoke.json'),
      ],
      junitPath: join(root, 'newman.xml'),
    });

    expect(result.summary.events.request).toBe(1);
    expect(result.summary.jest.tests).toBe(3);
    expect(result.summary.jest.failed).toBe(1);
    expect(result.summary.jestByTier.smoke.tests).toBe(1);
    expect(result.summary.tiers.smoke.jestTests).toBe(1);
    expect(result.summary.newman?.tests).toBe(10);
    expect(result.summary.failures.length).toBeGreaterThan(0);
    expect(readFileSync(result.htmlPath, 'utf8')).toContain(
      'Relatório de testes',
    );
  });

  it('inclui a cobertura unitária da API no resumo e no HTML', () => {
    writeFileSync(
      join(reportDir, 'coverage-summary.json'),
      JSON.stringify({
        total: {
          statements: { total: 100, covered: 92, pct: 92 },
          branches: { total: 50, covered: 41, pct: 82 },
          functions: { total: 20, covered: 18, pct: 90 },
          lines: { total: 99, covered: 91, pct: 91.92 },
        },
      }),
    );

    const result = new ReportManager().generate({
      runId: 'r2',
      logDir,
      reportDir,
      coverageJsonPath: join(reportDir, 'coverage-summary.json'),
    });

    expect(result.summary.coverage?.branches.pct).toBe(82);
    expect(result.summary.coverage?.statements.covered).toBe(92);
    expect(readFileSync(result.htmlPath, 'utf8')).toContain(
      'Cobertura unitária da API',
    );
    expect(readFileSync(result.htmlPath, 'utf8')).toContain('82%');
  });

  it('agrega eventos de logs gerados por múltiplos workers em paralelo', () => {
    writeFileSync(
      join(logDir, 'run-r3.jsonl'),
      `${JSON.stringify({ event: 'test.start' })}\n`,
    );
    writeFileSync(
      join(logDir, 'run-r3-w2.jsonl'),
      `${JSON.stringify({ event: 'request' })}\n${JSON.stringify({ event: 'assertion' })}\n`,
    );
    writeFileSync(
      join(logDir, 'run-r3-w3.jsonl'),
      `${JSON.stringify({ event: 'request' })}\n${JSON.stringify({ event: 'response' })}\n`,
    );

    const result = new ReportManager().generate({
      runId: 'r3',
      logDir,
      reportDir,
    });

    expect(result.summary.events['test.start']).toBe(1);
    expect(result.summary.events.request).toBe(2);
    expect(result.summary.events.assertion).toBe(1);
    expect(result.summary.events.response).toBe(1);
  });
});
