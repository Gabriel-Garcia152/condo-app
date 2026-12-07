import { resolve } from 'path';
import { loadAutomationConfig } from '../config/config.loader';
import { ReportManager } from '../core/report-manager';
import { analyzeTcl } from '../core/tcl-analyzer';

const runId = process.argv[2] ?? process.env.E2E_RUN_ID ?? 'manual';
const config = loadAutomationConfig({ generateRunId: false });

const tcl = analyzeTcl({
  apiRoot: config.apiRoot,
  logDir: config.logDir,
});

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
  tcl,
});

console.log(`Relatório gerado: ${report.htmlPath}`);
console.log(`Resumo JSON: ${report.jsonPath}`);
console.log(
  `TCL: ${tcl.level} (${tcl.totals.covered}/${tcl.totals.operations} operações, ${tcl.percentages.contract}% contrato, ${tcl.percentages.schema}% schema)`,
);
if (report.summary.failures.length > 0) {
  process.exitCode = 1;
}
