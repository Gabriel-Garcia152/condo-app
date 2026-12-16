jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({ mocked: true })),
}));

import type { FactoryProvider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';
import {
  SUPABASE_ADMIN_CLIENT,
  SUPABASE_ANON_CLIENT,
} from './supabase.constants';
import {
  supabaseAdminProvider,
  supabaseAnonProvider,
} from './supabase.providers';

type Factory = (config: ConfigService) => unknown;

const anonFactory = (supabaseAnonProvider as FactoryProvider)
  .useFactory as Factory;
const adminFactory = (supabaseAdminProvider as FactoryProvider)
  .useFactory as Factory;

const makeConfig = (values: Record<string, string>) =>
  ({
    getOrThrow: jest.fn((key: string) => {
      if (key in values) return values[key];
      throw new Error(`missing ${key}`);
    }),
  }) as unknown as ConfigService;

describe('supabase providers', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('creates the anon client with normalized URL and auth options', () => {
    const config = makeConfig({
      SUPABASE_URL: 'http://localhost:54321/',
      SUPABASE_ANON_KEY: 'anon-key',
    });

    expect((supabaseAnonProvider as FactoryProvider).provide).toBe(
      SUPABASE_ANON_CLIENT,
    );
    expect(anonFactory(config)).toEqual({ mocked: true });
    expect(createClient).toHaveBeenCalledWith(
      'http://localhost:54321',
      'anon-key',
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
  });

  it('creates the admin client with the service role key', () => {
    const config = makeConfig({
      SUPABASE_URL: 'https://ref.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    });

    expect((supabaseAdminProvider as FactoryProvider).provide).toBe(
      SUPABASE_ADMIN_CLIENT,
    );
    expect(adminFactory(config)).toEqual({ mocked: true });
    expect(createClient).toHaveBeenCalledWith(
      'https://ref.supabase.co',
      'service-key',
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  });

  it('rejects an invalid URL', () => {
    const config = makeConfig({
      SUPABASE_URL: 'not-a-url',
      SUPABASE_ANON_KEY: 'anon-key',
    });

    expect(() => anonFactory(config)).toThrow('SUPABASE_URL inválida');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects a project URL with a path suffix', () => {
    const config = makeConfig({
      SUPABASE_URL: 'https://ref.supabase.co/rest/v1',
      SUPABASE_ANON_KEY: 'anon-key',
    });

    expect(() => anonFactory(config)).toThrow('sem path');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects HTTP in production', () => {
    process.env.NODE_ENV = 'production';
    const config = makeConfig({
      SUPABASE_URL: 'http://ref.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
    });

    expect(() => anonFactory(config)).toThrow('deve usar HTTPS em produção');
  });

  it('accepts HTTPS in production', () => {
    process.env.NODE_ENV = 'production';
    const config = makeConfig({
      SUPABASE_URL: 'https://ref.supabase.co/',
      SUPABASE_ANON_KEY: 'anon-key',
    });

    expect(() => anonFactory(config)).not.toThrow();
  });
});
