import { randomInt } from 'crypto';
import { getE2eEmailPrefix, getE2ePrefix } from '../e2e-env';

let cnpjSequence = 0;

export function e2eName(label: string): string {
  return `${getE2ePrefix()}${label}`;
}

export function e2eEmail(label: string): string {
  return `${getE2eEmailPrefix()}${label}@example.com`;
}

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

export function e2eId(label: string): string {
  return `${getE2ePrefix()}${label}-${Date.now().toString(36)}`;
}
