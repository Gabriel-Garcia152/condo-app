import {
  createTestProfile,
  DEFAULT_TEST_PROFILE,
  isTestSpeed,
  isTestTier,
} from './test-profile';

describe('test profile', () => {
  it('usa regression/slow como perfil padrão', () => {
    expect(DEFAULT_TEST_PROFILE).toEqual({ tier: 'regression', speed: 'slow' });
    expect(createTestProfile()).toEqual(DEFAULT_TEST_PROFILE);
  });

  it('cria perfis explícitos', () => {
    expect(createTestProfile('smoke', 'fast')).toEqual({
      tier: 'smoke',
      speed: 'fast',
    });
  });

  it('valida os valores conhecidos', () => {
    expect(isTestTier('smoke')).toBe(true);
    expect(isTestTier('unknown')).toBe(false);
    expect(isTestSpeed('fast')).toBe(true);
    expect(isTestSpeed('unknown')).toBe(false);
  });
});
