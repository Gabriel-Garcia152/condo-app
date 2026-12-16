import pino, { Logger } from 'pino';
import { resolve } from 'path';
import type { AutomationConfig } from '../config/config.loader';
import type { TestProfile } from './test-profile';

export type LogEvent =
  | 'test.start'
  | 'request'
  | 'response'
  | 'contract'
  | 'assertion'
  | 'test.end'
  | 'cleanup'
  | 'validation.dataset'
  | 'newman.summary';

export interface LoggerMeta extends Partial<TestProfile> {
  suite: string;
  testCase?: string;
  correlationId?: string;
}

export function resolveWorkerLogFileName(
  runId: string,
  workerId?: string,
): string {
  if (!workerId || workerId === '1') {
    return `run-${runId}.jsonl`;
  }
  return `run-${runId}-w${workerId}.jsonl`;
}

export function createExecutionLogger(
  config: AutomationConfig,
  meta: LoggerMeta,
): Logger {
  const destination = pino.destination({
    dest: resolve(
      config.logDir,
      resolveWorkerLogFileName(config.runId, config.workerId),
    ),
    append: true,
  });

  const base: Record<string, unknown> = {
    runId: config.runId,
    workerId: config.workerId,
    suite: meta.suite,
    testCase: meta.testCase ?? 'setup',
    correlationId: meta.correlationId ?? config.runId,
  };
  if (meta.tier) {
    base.tier = meta.tier;
  }
  if (meta.speed) {
    base.speed = meta.speed;
  }

  return pino(
    {
      level: config.logLevel,
      base,
      redact: {
        paths: [
          '*.cookie',
          '*.headers.cookie',
          '*.headers.set-cookie',
          '*.headers.authorization',
          '*.password',
          '*.body.password',
          '*.token',
          '*.serviceRoleKey',
        ],
        censor: '[REDACTED]',
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    },
    destination,
  );
}

export function logEvent(
  logger: Logger,
  event: LogEvent,
  fields: Record<string, unknown> = {},
): void {
  logger.info({ event, ...fields }, event);
}
