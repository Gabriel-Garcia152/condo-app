import { e2eCnpj, e2eEmail, e2eId, e2eName } from './generators';

describe('generators worker isolation', () => {
  const originalWorker = process.env.JEST_WORKER_ID;
  const originalPrefix = process.env.E2E_PREFIX;
  const originalEmailPrefix = process.env.E2E_EMAIL_PREFIX;

  afterEach(() => {
    process.env.JEST_WORKER_ID = originalWorker;
    process.env.E2E_PREFIX = originalPrefix;
    process.env.E2E_EMAIL_PREFIX = originalEmailPrefix;
  });

  it('gera CNPJs únicos de 14 dígitos mesmo em chamadas consecutivas', () => {
    process.env.JEST_WORKER_ID = '2';
    const generated = new Set(Array.from({ length: 20 }, () => e2eCnpj()));

    expect(generated.size).toBe(20);
    for (const cnpj of generated) {
      expect(cnpj).toMatch(/^\d{14}$/);
      expect(cnpj.startsWith('2')).toBe(true);
    }
  });

  it('incorpora identificador de worker no e2eId quando em paralelo', () => {
    process.env.JEST_WORKER_ID = '4';
    process.env.E2E_PREFIX = 'E2E-run-';
    process.env.E2E_EMAIL_PREFIX = 'e2e-run-';

    expect(e2eName('Condo')).toBe('E2E-run-Condo');
    expect(e2eEmail('user')).toBe('e2e-run-user@example.com');
    expect(e2eId('item')).toMatch(/^E2E-run-w4-item-/);
  });
});
