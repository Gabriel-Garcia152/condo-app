import { existsSync, readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';

export interface TclOperationResult {
  operation: string;
  method: string;
  path: string;
  covered: boolean;
  contentTypes: boolean;
  statusAssertions: boolean;
  parameters: boolean;
  negativeValidation: boolean;
  contract: boolean;
  schema: boolean;
  missing: string[];
}

export interface TclTotals {
  operations: number;
  covered: number;
  contentTypes: number;
  statusAssertions: number;
  parameters: number;
  negativeValidation: number;
  contract: number;
  schema: number;
}

export interface TclPercentages {
  coverage: number;
  contentTypes: number;
  statusAssertions: number;
  parameters: number;
  negativeValidation: number;
  contract: number;
  schema: number;
}

export interface TclSummary {
  generatedAt: string;
  level: string;
  levels: Record<string, boolean>;
  totals: TclTotals;
  percentages: TclPercentages;
  flows: number;
  validation: { executed: boolean; cases: number };
  gaps: Array<{ operation: string; missing: string[] }>;
  operations: TclOperationResult[];
}

export interface TclAnalyzerInput {
  apiRoot: string;
  logDir: string;
  runId?: string;
}

interface OperationDefinition {
  method: string;
  path: string;
  key: string;
  parameterCount: number;
  matcher: RegExp;
}

interface OperationEvidence {
  responses: number;
  statusAssertions: boolean;
  negativeValidation: boolean;
  parameters: boolean;
  contractSeen: boolean;
  contractPassed: boolean;
  schemaSeen: boolean;
  schemaPassed: boolean;
  contentTypeSeen: boolean;
  contentTypePassed: boolean;
}

interface LogEntry {
  event?: string;
  operation?: string;
  status?: number;
  outcome?: string;
  expectedStatus?: number;
  expectedContentType?: string;
  actualContentType?: string;
  schemaValidated?: boolean;
  http?: { method?: string; path?: string };
  queryFields?: string[];
  bodyFields?: string[];
  testCase?: string;
  cases?: number;
  dataset?: string;
}

const HTTP_DECORATOR = /@(Get|Post|Put|Patch|Delete)\(([^)]*)\)/g;
const CONTROLLER_DECORATOR = /@Controller\(\s*(?:['"`]([^'"`]*)['"`])?\s*\)/;
const QUOTED = /['"`]([^'"`]*)['"`]/g;

function canonicalPath(base: string, path: string): string {
  const segments = [base, path]
    .filter((part) => part.length > 0)
    .join('/')
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) =>
      segment.startsWith(':') ? `{${segment.slice(1)}}` : segment,
    );
  return `/${segments.join('/')}`.replace(/\/$/, '') || '/';
}

function pathMatcher(path: string): RegExp {
  const source = path
    .split('/')
    .map((segment) =>
      segment.startsWith('{')
        ? '[^/]+'
        : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    )
    .join('/');
  return new RegExp(`^${source}/?$`);
}

function controllerOperations(file: string): OperationDefinition[] {
  const text = readFileSync(file, 'utf8');
  if (text.includes('@ApiExcludeController')) {
    return [];
  }
  const base = CONTROLLER_DECORATOR.exec(text)?.[1] ?? '';
  const operations: OperationDefinition[] = [];

  HTTP_DECORATOR.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = HTTP_DECORATOR.exec(text)) !== null) {
    const method = match[1].toUpperCase();
    const args = match[2];
    const paths: string[] = [];
    QUOTED.lastIndex = 0;
    let quoted: RegExpExecArray | null;
    while ((quoted = QUOTED.exec(args)) !== null) {
      paths.push(quoted[1]);
    }
    if (paths.length === 0) {
      paths.push('');
    }
    for (const path of paths) {
      const fullPath = canonicalPath(base, path);
      operations.push({
        method,
        path: fullPath,
        key: `${method} ${fullPath}`,
        parameterCount: (fullPath.match(/\{/g) ?? []).length,
        matcher: pathMatcher(fullPath),
      });
    }
  }

  return operations;
}

function walk(directory: string, matcher: (file: string) => boolean): string[] {
  if (!existsSync(directory)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(fullPath, matcher));
    } else if (matcher(fullPath)) {
      files.push(fullPath);
    }
  }
  return files;
}

function buildCatalog(apiRoot: string): OperationDefinition[] {
  const operations = walk(resolve(apiRoot, 'src'), (file) =>
    file.endsWith('.controller.ts'),
  ).flatMap(controllerOperations);

  const unique = new Map<string, OperationDefinition>();
  for (const operation of operations) {
    unique.set(operation.key, operation);
  }

  return [...unique.values()].sort(
    (a, b) =>
      a.parameterCount - b.parameterCount || b.path.length - a.path.length,
  );
}

function findOperation(
  catalog: OperationDefinition[],
  method: string | undefined,
  path: string | undefined,
): OperationDefinition | undefined {
  if (!method || !path) return undefined;
  const normalized = `/${path.split('?')[0]?.replace(/^\/+|\/+$/g, '')}`;
  return catalog.find(
    (operation) =>
      operation.method === method.toUpperCase() &&
      operation.matcher.test(normalized),
  );
}

function resolveOperation(
  catalog: OperationDefinition[],
  entry: LogEntry,
): OperationDefinition | undefined {
  if (entry.operation) {
    const direct = catalog.find(
      (operation) => operation.key === entry.operation,
    );
    if (direct) return direct;
  }
  return findOperation(catalog, entry.http?.method, entry.http?.path);
}

function logFiles(logDir: string, runId?: string): string[] {
  if (!existsSync(logDir)) return [];
  const files = readdirSync(logDir)
    .filter((file) => file.endsWith('.jsonl'))
    .filter((file) => (runId ? file === `run-${runId}.jsonl` : true))
    .sort();
  return files.map((file) => resolve(logDir, file));
}

function percent(covered: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((covered / total) * 1000) / 10;
}

function emptyEvidence(): OperationEvidence {
  return {
    responses: 0,
    statusAssertions: false,
    negativeValidation: false,
    parameters: false,
    contractSeen: false,
    contractPassed: true,
    schemaSeen: false,
    schemaPassed: true,
    contentTypeSeen: false,
    contentTypePassed: true,
  };
}

function isWriteMethod(method: string): boolean {
  return method === 'POST' || method === 'PUT' || method === 'PATCH';
}

function isBodylessPost(operation: string): boolean {
  return (
    operation === 'POST /auth/logout' || operation === 'POST /auth/refresh'
  );
}

export function analyzeTcl(input: TclAnalyzerInput): TclSummary {
  const catalog = buildCatalog(input.apiRoot);
  const evidence = new Map<string, OperationEvidence>();
  const flows = new Map<string, Set<string>>();
  let validationExecuted = false;
  let validationCases = 0;

  const evidenceFor = (key: string): OperationEvidence => {
    const current = evidence.get(key);
    if (current) return current;
    const created = emptyEvidence();
    evidence.set(key, created);
    return created;
  };

  for (const file of logFiles(input.logDir, input.runId)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      let entry: LogEntry;
      try {
        entry = JSON.parse(line) as LogEntry;
      } catch {
        continue;
      }

      if (entry.event === 'validation.dataset') {
        validationExecuted = true;
        validationCases = Math.max(validationCases, entry.cases ?? 0);
        continue;
      }

      const operation = resolveOperation(catalog, entry);
      if (!operation) continue;
      const current = evidenceFor(operation.key);

      if (
        entry.event === 'assertion' &&
        typeof entry.expectedStatus === 'number'
      ) {
        current.statusAssertions = true;
        if (entry.expectedStatus >= 400 && entry.expectedStatus < 500) {
          current.negativeValidation = true;
        }
        continue;
      }

      if (entry.event === 'contract') {
        const passed = entry.outcome === 'passed';
        current.contractSeen = true;
        current.contractPassed = current.contractPassed && passed;
        current.contentTypeSeen =
          current.contentTypeSeen || entry.expectedContentType !== undefined;
        current.contentTypePassed = current.contentTypePassed && passed;
        current.schemaSeen =
          current.schemaSeen ||
          entry.schemaValidated === true ||
          entry.expectedContentType === 'application/json';
        current.schemaPassed =
          current.schemaPassed &&
          (entry.expectedContentType === undefined
            ? true
            : entry.schemaValidated === true && passed);
        continue;
      }

      if (entry.event === 'response' && typeof entry.status === 'number') {
        current.responses += 1;
        const hasParameters =
          operation.parameterCount > 0 ||
          (entry.bodyFields?.length ?? 0) > 0 ||
          (entry.queryFields?.length ?? 0) > 0 ||
          !isWriteMethod(operation.method) ||
          isBodylessPost(operation.key);
        current.parameters = current.parameters || hasParameters;

        const testCase = entry.testCase ?? 'unknown';
        if (!testCase.includes('.setup')) {
          const group = flows.get(testCase) ?? new Set<string>();
          group.add(operation.key);
          flows.set(testCase, group);
        }
      }
    }
  }

  const results: TclOperationResult[] = catalog.map((operation) => {
    const current = evidence.get(operation.key) ?? emptyEvidence();
    const covered = current.responses > 0 || current.contractSeen;
    const contentTypes =
      covered && (!current.contentTypeSeen || current.contentTypePassed);
    const statusAssertions = current.statusAssertions;
    const parameters = covered && current.parameters;
    const contract = covered && current.contractSeen && current.contractPassed;
    const schema = covered && (!current.schemaSeen || current.schemaPassed);

    const missing: string[] = [];
    if (!covered) missing.push('TCL2 cobertura');
    if (!contentTypes) missing.push('TCL3 content-type');
    if (!statusAssertions) missing.push('TCL4 status');
    if (!parameters) missing.push('TCL4 parâmetros');
    if (!current.negativeValidation) missing.push('TCL5 validação');
    if (!contract) missing.push('TCL6 contrato');
    if (!schema) missing.push('TCL6 schema');

    return {
      operation: operation.key,
      method: operation.method,
      path: operation.path,
      covered,
      contentTypes,
      statusAssertions,
      parameters,
      negativeValidation: current.negativeValidation,
      contract,
      schema,
      missing,
    };
  });

  const totals: TclTotals = {
    operations: results.length,
    covered: results.filter((item) => item.covered).length,
    contentTypes: results.filter((item) => item.contentTypes).length,
    statusAssertions: results.filter((item) => item.statusAssertions).length,
    parameters: results.filter((item) => item.parameters).length,
    negativeValidation: results.filter((item) => item.negativeValidation)
      .length,
    contract: results.filter((item) => item.contract).length,
    schema: results.filter((item) => item.schema).length,
  };

  const percentages: TclPercentages = {
    coverage: percent(totals.covered, totals.operations),
    contentTypes: percent(totals.contentTypes, totals.operations),
    statusAssertions: percent(totals.statusAssertions, totals.operations),
    parameters: percent(totals.parameters, totals.operations),
    negativeValidation: percent(totals.negativeValidation, totals.operations),
    contract: percent(totals.contract, totals.operations),
    schema: percent(totals.schema, totals.operations),
  };

  const flowCount = [...flows.values()].filter(
    (group) => group.size >= 2,
  ).length;

  const levels: Record<string, boolean> = {
    TCL0: true,
    TCL1: totals.operations > 0,
    TCL2: totals.operations > 0 && percentages.coverage === 100,
    TCL3:
      totals.operations > 0 &&
      percentages.coverage === 100 &&
      percentages.contentTypes === 100,
    TCL4:
      totals.operations > 0 &&
      percentages.coverage === 100 &&
      percentages.contentTypes === 100 &&
      percentages.statusAssertions === 100 &&
      percentages.parameters === 100,
    TCL5:
      totals.operations > 0 &&
      percentages.coverage === 100 &&
      percentages.contentTypes === 100 &&
      percentages.statusAssertions === 100 &&
      percentages.parameters === 100 &&
      validationExecuted &&
      validationCases > 0,
    TCL6:
      totals.operations > 0 &&
      percentages.coverage === 100 &&
      percentages.contentTypes === 100 &&
      percentages.statusAssertions === 100 &&
      percentages.parameters === 100 &&
      validationExecuted &&
      validationCases > 0 &&
      percentages.contract === 100 &&
      percentages.schema === 100,
    TCL7: false,
  };
  levels.TCL7 = levels.TCL6 && flowCount > 0;

  const level =
    [...Object.keys(levels)].reverse().find((candidate) => levels[candidate]) ??
    'TCL0';

  return {
    generatedAt: new Date().toISOString(),
    level,
    levels,
    totals,
    percentages,
    flows: flowCount,
    validation: { executed: validationExecuted, cases: validationCases },
    gaps: results
      .filter((item) => item.missing.length > 0)
      .map((item) => ({ operation: item.operation, missing: item.missing }))
      .slice(0, 25),
    operations: results,
  };
}
