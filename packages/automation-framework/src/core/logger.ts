import pino, { Logger } from 'pino';
import { resolve } from 'path';
import type { AutomationConfig } from '../config/config.loader';

export type LogEvent =
  | 'test.start'
  | 'request'
  | 'response'
  | 'assertion'
  | 'test.end'
  | 'cleanup'
  | 'newman.summary';

export interface LoggerMeta {
  suite: string;
  testCase?: string;
  correlationId?: string;
}

export function createExecutionLogger(
  config: AutomationConfig,
  meta: LoggerMeta,
): Logger {
  const destination = pino.destination({
    dest: resolve(config.logDir, `run-${config.runId}.jsonl`),
    append: true,
  });

  return pino(
    {
      level: config.logLevel,
      base: {
        runId: config.runId,
        suite: meta.suite,
        testCase: meta.testCase ?? 'setup',
        correlationId: meta.correlationId ?? config.runId,
      },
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
