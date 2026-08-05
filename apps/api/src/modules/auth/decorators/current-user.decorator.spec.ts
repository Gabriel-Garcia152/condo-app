import { CurrentUser } from './current-user.decorator';
import type { ExecutionContext } from '@nestjs/common';

jest.mock('@nestjs/common', () => {
  const actual =
    jest.requireActual<typeof import('@nestjs/common')>('@nestjs/common');
  return {
    ...actual,
    createParamDecorator: jest.fn(
      (factory: (data: unknown, ctx: ExecutionContext) => unknown) => factory,
    ) as unknown as typeof actual.createParamDecorator,
  };
});

describe('CurrentUser decorator', () => {
  it('returns the user from the request', () => {
    const user = { id: 'user-1', role: 'RESIDENT' };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;

    expect(CurrentUser(null, ctx)).toEqual(user);
  });

  it('returns undefined when the request has no user', () => {
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({}) }),
    } as unknown as ExecutionContext;

    expect(CurrentUser(null, ctx)).toBeUndefined();
  });
});
