import {
  assertAutomationEnvironment,
  loadAutomationConfig,
} from '@condo-app/automation-framework';
import { resolve } from 'path';

export const SEED_PASSWORD = 'SenhaSegura123';

export const SEED_USERS = {
  admin: 'admin@condo.app',
  syndic: 'sindico@condo.app',
  resident: 'morador@condo.app',
  pending: 'pendente@condo.app',
  worker: 'prestador@condo.app',
  electrician: 'eletricista@condo.app',
  painter: 'pintor@condo.app',
} as const;

export function loadE2eEnv(options: { generateRunId?: boolean } = {}): void {
  loadAutomationConfig({
    envDir: resolve(__dirname, '..'),
    generateRunId: options.generateRunId !== false,
  });
}

export function assertE2eEnvironment(): void {
  assertAutomationEnvironment();
}

export function getE2ePrefix(): string {
  return process.env.E2E_PREFIX ?? 'E2E-';
}

export function getE2eEmailPrefix(): string {
  return process.env.E2E_EMAIL_PREFIX ?? 'e2e-';
}
