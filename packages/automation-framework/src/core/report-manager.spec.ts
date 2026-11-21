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
      join(root, 'newman.xml'),
      '<testsuites tests="10" failures="1" errors="0"><testsuite name="a" /></testsuites>',
    );

    const result = new ReportManager().generate({
      runId: 'r1',
      logDir,
      reportDir,
      jestJsonPath: join(reportDir, 'jest-e2e.json'),
      junitPath: join(root, 'newman.xml'),
    });

    expect(result.summary.events.request).toBe(1);
    expect(result.summary.jest.failed).toBe(1);
    expect(result.summary.newman?.tests).toBe(10);
    expect(result.summary.failures.length).toBeGreaterThan(0);
    expect(readFileSync(result.htmlPath, 'utf8')).toContain(
      'Relatório de testes',
    );
  });
});
