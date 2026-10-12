import { RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';
import {
  CondominiumRole,
  EffectiveRole,
  GlobalRole,
} from '@condo-app/shared-types';

function makeContext(user: { role: EffectiveRole } | undefined) {
  return {
    getHandler: jest.fn(),
    getClass: jest.fn(),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  };
}

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('allows access when no roles are required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const ctx = makeContext({ role: CondominiumRole.RESIDENT }) as never;
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows access when the user has the required role', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([GlobalRole.PLATFORM_ADMIN]);
    const ctx = makeContext({ role: GlobalRole.PLATFORM_ADMIN }) as never;
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws ForbiddenException when the user lacks the required role', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([GlobalRole.PLATFORM_ADMIN]);
    const ctx = makeContext({ role: CondominiumRole.RESIDENT }) as never;
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when there is no authenticated user', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([GlobalRole.PLATFORM_ADMIN]);
    const ctx = makeContext(undefined) as never;
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
