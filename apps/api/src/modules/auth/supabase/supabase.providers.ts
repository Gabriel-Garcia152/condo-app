import type { Provider } from '@nestjs/common';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ConfigService } from '@nestjs/config';
import {
  SUPABASE_ANON_CLIENT,
  SUPABASE_ADMIN_CLIENT,
} from './supabase.constants';

function normalizeUrl(url: string): string {
  if (process.env.NODE_ENV === 'production' && !url.startsWith('https://')) {
    throw new Error('SUPABASE_URL deve usar HTTPS em produção');
  }
  return url.replace(/\/+$/, '');
}

function createSupabaseClient(
  config: ConfigService,
  role: 'anon' | 'service-role',
): SupabaseClient {
  const url = normalizeUrl(config.getOrThrow<string>('SUPABASE_URL'));
  const key =
    role === 'anon'
      ? config.getOrThrow<string>('SUPABASE_ANON_KEY')
      : config.getOrThrow<string>('SUPABASE_SERVICE_ROLE_KEY');

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const supabaseAnonProvider: Provider = {
  provide: SUPABASE_ANON_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    createSupabaseClient(config, 'anon'),
};

export const supabaseAdminProvider: Provider = {
  provide: SUPABASE_ADMIN_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    createSupabaseClient(config, 'service-role'),
};