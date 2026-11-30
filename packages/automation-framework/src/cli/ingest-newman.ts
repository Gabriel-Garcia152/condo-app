import { resolve } from 'path';
import { loadAutomationConfig } from '../config/config.loader';
import { createExecutionLogger } from '../core/logger';
import { isTestSpeed, isTestTier } from '../core/test-profile';
import { ingestNewmanReport } from '../adapters/newman-reporter';

const xmlPath = process.argv[2];
const folder = process.argv[4] ?? 'collection';
const tier = process.argv[5] ?? 'regression';
const speed = process.argv[6] ?? 'slow';

if (!xmlPath) {
  console.error('Uso: ingest-newman <xml> [runId] [folder] [tier] [speed]');
  process.exitCode = 1;
} else if (!isTestTier(tier) || !isTestSpeed(speed)) {
  console.error(`Perfil inválido: tier=${tier} speed=${speed}`);
  process.exitCode = 1;
} else {
  const config = loadAutomationConfig({ generateRunId: false });
  const runId = process.argv[3] ?? config.runId;
  const logger = createExecutionLogger(config, {
    suite: 'newman',
    tier,
    speed,
  });
  const summary = ingestNewmanReport(
    resolve(xmlPath),
    logger,
    runId,
    folder,
    tier,
    speed,
  );
  console.log(
    summary
      ? `Newman: ${summary.tests} requisições, ${summary.failures + summary.errors} falhas`
      : 'Relatório Newman não encontrado; nada a registrar',
  );
}
