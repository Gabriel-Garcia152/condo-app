export {
  e2eCnpj,
  e2eEmail,
  e2eName,
  e2ePhone,
} from '@condo-app/automation-framework';
import { getE2ePrefix } from '../e2e-env';

export function e2eId(label: string): string {
  return `${getE2ePrefix()}${label}-${Date.now().toString(36)}`;
}
