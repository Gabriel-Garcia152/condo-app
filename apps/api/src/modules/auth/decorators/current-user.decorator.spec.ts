import { CurrentUser } from './current-user.decorator';
import { createParamDecorator } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';

jest.mock('@nestjs/common', () => {
  const actual = jest.requireActual('@nestjs/common');
  return {
    ...actual,
    createParamDecorator: jest.fn(
      (factory: (data: unknown, ctx: ExecutionContext) => unknown) => factory,
    ),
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
