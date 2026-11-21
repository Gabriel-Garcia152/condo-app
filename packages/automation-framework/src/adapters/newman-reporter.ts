import { existsSync, readFileSync } from 'fs';

export interface NewmanSummary {
  tests: number;
  failures: number;
  errors: number;
  time: number;
  suites: number;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function parseNewmanSummary(xml: string): NewmanSummary {
  const testsuites = xml.match(/<testsuites\b[^>]*>/)?.[0] ?? '';
  const suites = Array.from(xml.matchAll(/<testsuite\b[^>]*>/g)).map(
    (match) => match[0],
  );

  return {
    tests: Number(testsuites.match(/tests="(\d+)"/)?.[1] ?? 0),
    failures: Number(testsuites.match(/failures="(\d+)"/)?.[1] ?? 0),
    errors: Number(testsuites.match(/errors="(\d+)"/)?.[1] ?? 0),
    time: Number(testsuites.match(/time="([\d.]+)"/)?.[1] ?? 0),
    suites: suites.length,
  };
}

export function ingestNewmanReport(
  xmlPath: string,
  logger: { info: (fields: Record<string, unknown>, message: string) => void },
  runId: string,
): NewmanSummary | undefined {
  if (!existsSync(xmlPath)) {
    return undefined;
  }

  const summary = parseNewmanSummary(readFileSync(xmlPath, 'utf8'));
  logger.info(
    {
      event: 'newman.summary',
      runId,
      suite: 'newman',
      testCase: 'collection',
      correlationId: runId,
      tests: summary.tests,
      failures: summary.failures + summary.errors,
      durationMs: Math.round(summary.time * 1000),
      message: decodeEntities('Resumo da coleção Newman'),
    },
    'newman.summary',
  );
  return summary;
}
