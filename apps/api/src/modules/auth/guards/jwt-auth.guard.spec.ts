import { ExecutionContext } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  it('should be defined', () => {
    expect(new JwtAuthGuard()).toBeDefined();
  });

  it('delegates to the passport guard canActivate', () => {
    const guard = new JwtAuthGuard();
    const parentPrototype = Object.getPrototypeOf(
      Object.getPrototypeOf(guard),
    ) as { canActivate: (context: ExecutionContext) => boolean };
    const superSpy = jest
      .spyOn(parentPrototype, 'canActivate')
      .mockReturnValue(true);

    const context = {} as ExecutionContext;
    expect(guard.canActivate(context)).toBe(true);
    expect(superSpy).toHaveBeenCalledWith(context);
  });
});
