import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  loadAutomationConfig,
  resolveWorkerId,
  scopePrefixForWorker,
} from './config.loader';

describe('config.loader worker isolation & failFast', () => {
  const originalEnv = { ...process.env };
  let tempRoot: string;

  beforeEach(() => {
    tempRoot = mkdtempSync(join(tmpdir(), 'condo-cfg-'));
    process.env = { ...originalEnv };
    delete process.env.JEST_WORKER_ID;
    delete process.env.E2E_RUN_ID;
    delete process.env.E2E_PREFIX;
    delete process.env.E2E_EMAIL_PREFIX;
    delete process.env.E2E_FAIL_FAST;
    delete process.env.FAIL_FAST;
    process.env.ARTIFACT_DIR = join(tempRoot, 'artifacts');
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it('mantém prefixo padrão quando JEST_WORKER_ID é 1 ou ausente', () => {
    expect(resolveWorkerId()).toBe('1');
    expect(scopePrefixForWorker('E2E-abc-', '1')).toBe('E2E-abc-');

    const config = loadAutomationConfig({
      envDir: tempRoot,
      repoRoot: tempRoot,
    });

    expect(config.workerId).toBe('1');
    expect(config.prefix).toBe(`E2E-${config.runId}-`);
    expect(config.emailPrefix).toBe(`e2e-${config.runId}-`);
    expect(config.failFast).toBe(false);
  });

  it('escopa prefixos por worker quando rodando em paralelo e evita duplicação', () => {
    process.env.JEST_WORKER_ID = '3';
    process.env.E2E_RUN_ID = 'parallel1';
    process.env.E2E_FAIL_FAST = 'true';

    const first = loadAutomationConfig({
      envDir: tempRoot,
      repoRoot: tempRoot,
    });
    const second = loadAutomationConfig({
      envDir: tempRoot,
      repoRoot: tempRoot,
      generateRunId: false,
    });

    expect(first.workerId).toBe('3');
    expect(first.prefix).toBe('E2E-parallel1-w3-');
    expect(first.emailPrefix).toBe('e2e-parallel1-w3-');
    expect(first.failFast).toBe(true);
    expect(second.prefix).toBe('E2E-parallel1-w3-');
    expect(second.emailPrefix).toBe('e2e-parallel1-w3-');
  });
});
