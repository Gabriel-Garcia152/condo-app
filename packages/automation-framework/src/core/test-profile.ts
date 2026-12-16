export const TEST_TIERS = ['smoke', 'regression', 'extended'] as const;

export type TestTier = (typeof TEST_TIERS)[number];

export const TEST_SPEEDS = ['fast', 'slow'] as const;

export type TestSpeed = (typeof TEST_SPEEDS)[number];

export interface TestProfile {
  tier: TestTier;
  speed: TestSpeed;
}

export const DEFAULT_TEST_PROFILE: TestProfile = {
  tier: 'regression',
  speed: 'slow',
};

export function isTestTier(value: string): value is TestTier {
  return (TEST_TIERS as readonly string[]).includes(value);
}

export function isTestSpeed(value: string): value is TestSpeed {
  return (TEST_SPEEDS as readonly string[]).includes(value);
}

export function createTestProfile(
  tier: TestTier = DEFAULT_TEST_PROFILE.tier,
  speed: TestSpeed = DEFAULT_TEST_PROFILE.speed,
): TestProfile {
  return { tier, speed };
}
