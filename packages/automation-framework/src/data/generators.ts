import { randomInt } from 'crypto';

export function e2eName(label: string, prefix?: string): string {
  return `${prefix ?? process.env.E2E_PREFIX ?? 'E2E-'}${label}`;
}

export function e2eEmail(label: string, prefix?: string): string {
  return `${prefix ?? process.env.E2E_EMAIL_PREFIX ?? 'e2e-'}${label}@example.com`;
}

let cnpjSequence = 0;

export function e2eCnpj(): string {
  cnpjSequence += 1;
  const time = Date.now().toString().slice(-9);
  const sequence = cnpjSequence.toString().padStart(2, '0');
  const random = randomInt(0, 100).toString().padStart(2, '0');
  return `${time}${sequence}${random}`.slice(-14).padStart(14, '0');
}

export function e2ePhone(): string {
  return `1199${randomInt(1000000, 9999999)}`;
}

export function e2eId(label: string, prefix?: string): string {
  return `${prefix ?? process.env.E2E_PREFIX ?? 'E2E-'}${label}-${Date.now().toString(36)}`;
}
