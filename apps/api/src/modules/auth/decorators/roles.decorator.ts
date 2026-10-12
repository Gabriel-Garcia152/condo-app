import { SetMetadata } from '@nestjs/common';
import type { EffectiveRole } from '@condo-app/shared-types';

export const ROLES_KEY = 'roles';

/**
 * Aceita a união dos dois escopos: `GlobalRole.PLATFORM_ADMIN` convive com
 * `CondominiumRole.SYNDIC` no mesmo route decorator.
 */
export const Roles = (...roles: EffectiveRole[]) =>
  SetMetadata(ROLES_KEY, roles);
