import { resolve } from 'path';
import { loadAutomationConfig } from '../config/config.loader';
import { createExecutionLogger } from '../core/logger';
import { ingestNewmanReport } from '../adapters/newman-reporter';

const xmlPath = process.argv[2];
if (!xmlPath) {
  console.error('Uso: ingest-newman <caminho-do-newman-report.xml> [runId]');
  process.exitCode = 1;
} else {
  const config = loadAutomationConfig({ generateRunId: false });
  const runId = process.argv[3] ?? config.runId;
  const logger = createExecutionLogger(config, { suite: 'newman' });
  const summary = ingestNewmanReport(resolve(xmlPath), logger, runId);
  console.log(
    summary
      ? `Newman: ${summary.tests} requisições, ${summary.failures + summary.errors} falhas`
      : 'Relatório Newman não encontrado; nada a registrar',
  );
}
