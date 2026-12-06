import { randomInt } from 'crypto';

function workerTag(): string {
  const workerId = process.env.JEST_WORKER_ID?.trim();
  if (!workerId || workerId === '1') {
    return '';
  }
  return `w${workerId}-`;
}

export function e2eName(label: string, prefix?: string): string {
  return `${prefix ?? process.env.E2E_PREFIX ?? 'E2E-'}${label}`;
}

export function e2eEmail(label: string, prefix?: string): string {
  return `${prefix ?? process.env.E2E_EMAIL_PREFIX ?? 'e2e-'}${label}@example.com`;
}

let cnpjSequence = 0;

export function e2eCnpj(): string {
  cnpjSequence = (cnpjSequence + 1) % 100;
  const workerDigit = (process.env.JEST_WORKER_ID ?? '1')
    .replace(/\D/g, '')
    .slice(-1)
    .padStart(1, '1');
  const time = Date.now().toString().slice(-8);
  const sequence = cnpjSequence.toString().padStart(2, '0');
  const random = randomInt(0, 1000).toString().padStart(3, '0');
  return `${workerDigit}${time}${sequence}${random}`
    .slice(-14)
    .padStart(14, '0');
}

export function e2ePhone(): string {
  return `1199${randomInt(1000000, 9999999)}`;
}

export function e2eId(label: string, prefix?: string): string {
  return `${prefix ?? process.env.E2E_PREFIX ?? 'E2E-'}${workerTag()}${label}-${Date.now().toString(36)}`;
}
