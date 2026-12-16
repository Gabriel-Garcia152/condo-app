export interface PreconditionHooks {
  validateEnvironment?: () => void;
  assertSeed?: () => void | Promise<void>;
  installFixture?: () => void | Promise<void>;
}

export async function ensurePreconditions(
  hooks: PreconditionHooks,
): Promise<void> {
  hooks.validateEnvironment?.();
  await hooks.assertSeed?.();
  await hooks.installFixture?.();
}
