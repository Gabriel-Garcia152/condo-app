import type { Provider } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { ConfigService } from '@nestjs/config';
import {
  SUPABASE_ANON_CLIENT,
  SUPABASE_ADMIN_CLIENT,
} from './supabase.constants';

function normalizeUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`SUPABASE_URL inválida: "${url}"`);
  }

  const { protocol, pathname } = parsed;
  if (pathname !== '/') {
    throw new Error(
      `SUPABASE_URL deve ser a Project URL sem path (recebido: "${url}"). Use https://<ref>.supabase.co — sem sufixos como /rest/v1.`,
    );
  }
  if (process.env.NODE_ENV === 'production' && protocol !== 'https:') {
    throw new Error('SUPABASE_URL deve usar HTTPS em produção');
  }
  return url.replace(/\/+$/, '');
}

function createSupabaseClient(
  config: ConfigService,
  role: 'anon' | 'service-role',
) {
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
  useFactory: (config: ConfigService) => createSupabaseClient(config, 'anon'),
};

export const supabaseAdminProvider: Provider = {
  provide: SUPABASE_ADMIN_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    createSupabaseClient(config, 'service-role'),
};
