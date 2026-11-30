import { resolve } from 'path';
import { loadAutomationConfig } from '../config/config.loader';
import { ReportManager } from '../core/report-manager';

const runId = process.argv[2] ?? process.env.E2E_RUN_ID ?? 'manual';
const config = loadAutomationConfig({ generateRunId: false });

const report = new ReportManager().generate({
  runId,
  logDir: config.logDir,
  reportDir: config.reportDir,
  junitPath: resolve(config.apiRoot, 'newman-report.xml'),
  jestJsonPaths: [
    resolve(config.reportDir, 'jest-e2e-smoke.json'),
    resolve(config.reportDir, 'jest-e2e-regression.json'),
    resolve(config.reportDir, 'jest-e2e.json'),
  ],
  coverageJsonPath: resolve(config.apiRoot, 'coverage/coverage-summary.json'),
});

console.log(`Relatório gerado: ${report.htmlPath}`);
console.log(`Resumo JSON: ${report.jsonPath}`);
if (report.summary.failures.length > 0) {
  process.exitCode = 1;
}
