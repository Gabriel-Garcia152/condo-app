import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { analyzeTcl } from './tcl-analyzer';

function writeController(root: string): void {
  const src = join(root, 'src', 'modules', 'users');
  mkdirSync(src, { recursive: true });
  writeFileSync(
    join(src, 'users.controller.ts'),
    `import { Controller, Get, Post } from '@nestjs/common';

@Controller('users')
export class UsersController {
  @Get()
  findAll() {}

  @Get(':id')
  findOne() {}

  @Post()
  create() {}
}
`,
  );
}

function writeInternalController(root: string): void {
  const src = join(root, 'src', 'modules', 'metrics');
  mkdirSync(src, { recursive: true });
  writeFileSync(
    join(src, 'metrics.controller.ts'),
    `import { Controller, Get } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  @Get()
  scrape() {}
}
`,
  );
}

function writeLog(root: string, lines: Array<Record<string, unknown>>): void {
  const logDir = join(root, 'logs');
  mkdirSync(logDir, { recursive: true });
  writeFileSync(
    join(logDir, 'run-tcl.jsonl'),
    lines.map((line) => JSON.stringify(line)).join('\n'),
  );
}

describe('analyzeTcl', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'tcl-analyzer-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('computes levels from HTTP evidence and validation datasets', () => {
    writeController(root);
    writeLog(root, [
      {
        event: 'response',
        http: { method: 'get', path: '/users' },
        status: 200,
        testCase: 'Users flow',
      },
      {
        event: 'assertion',
        http: { method: 'get', path: '/users' },
        expectedStatus: 200,
      },
      {
        event: 'assertion',
        http: { method: 'get', path: '/users' },
        expectedStatus: 401,
      },
      {
        event: 'contract',
        operation: 'GET /users',
        outcome: 'passed',
        expectedContentType: 'application/json',
        schemaValidated: true,
      },
      {
        event: 'response',
        http: { method: 'get', path: '/users/123' },
        status: 200,
        testCase: 'Users flow',
      },
      {
        event: 'assertion',
        http: { method: 'get', path: '/users/123' },
        expectedStatus: 200,
      },
      {
        event: 'assertion',
        http: { method: 'get', path: '/users/123' },
        expectedStatus: 404,
      },
      {
        event: 'contract',
        operation: 'GET /users/{id}',
        outcome: 'passed',
        expectedContentType: 'application/json',
        schemaValidated: true,
      },
      {
        event: 'response',
        http: { method: 'post', path: '/users' },
        status: 201,
        testCase: 'Create user',
        bodyFields: ['name', 'email'],
      },
      {
        event: 'assertion',
        http: { method: 'post', path: '/users' },
        expectedStatus: 201,
      },
      {
        event: 'contract',
        operation: 'POST /users',
        outcome: 'passed',
        expectedContentType: 'application/json',
        schemaValidated: true,
      },
      {
        event: 'assertion',
        http: { method: 'post', path: '/users' },
        expectedStatus: 400,
      },
      {
        event: 'validation.dataset',
        dataset: 'request-validation.csv',
        cases: 9,
      },
    ]);

    const summary = analyzeTcl({ apiRoot: root, logDir: join(root, 'logs') });

    expect(summary.totals).toMatchObject({
      operations: 3,
      covered: 3,
      contentTypes: 3,
      statusAssertions: 3,
      parameters: 3,
      contract: 3,
      schema: 3,
    });
    expect(summary.validation).toEqual({ executed: true, cases: 9 });
    expect(summary.flows).toBe(1);
    expect(summary.level).toBe('TCL7');
    expect(summary.gaps).toEqual([]);
  });

  it('reports gaps for operations without HTTP evidence', () => {
    writeController(root);
    writeLog(root, []);

    const summary = analyzeTcl({ apiRoot: root, logDir: join(root, 'logs') });

    expect(summary.totals.operations).toBe(3);
    expect(summary.totals.covered).toBe(0);
    expect(summary.level).toBe('TCL1');
    expect(summary.gaps).toHaveLength(3);
  });

  it('ignores controllers excluded from the public API', () => {
    writeController(root);
    writeInternalController(root);
    writeLog(root, []);

    const summary = analyzeTcl({ apiRoot: root, logDir: join(root, 'logs') });

    expect(summary.totals.operations).toBe(3);
    expect(
      summary.operations.map((operation) => operation.operation),
    ).not.toContain('GET /metrics');
  });
});
