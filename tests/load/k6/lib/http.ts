import { check } from 'k6';
import http from 'k6/http';
import type { Session } from './auth.ts';

export interface LoadContext {
  baseUrl: string;
  testId: string;
  session: Session;
  writeEnabled: boolean;
}

export function get(ctx: LoadContext, endpoint: string, path: string) {
  const res = http.get(`${ctx.baseUrl}${path}`, {
    tags: { endpoint },
  });

  check(res, {
    [`${endpoint} 2xx`]: (r) => r.status >= 200 && r.status < 300,
  });

  return res;
}

function canReadStats(role?: string): boolean {
  return role === 'PLATFORM_ADMIN' || role === 'SYNDIC';
}

export function exerciseReads(ctx: LoadContext): void {
  get(ctx, 'users_me', '/users/me');
  get(ctx, 'condominium_list', '/condominium');
  get(ctx, 'request_list', '/request');

  if (ctx.session.requestId) {
    get(ctx, 'request_detail', `/request/${ctx.session.requestId}`);
  }

  if (ctx.session.condominiumId) {
    get(ctx, 'condominium_detail', `/condominium/${ctx.session.condominiumId}`);
    if (canReadStats(ctx.session.role)) {
      get(
        ctx,
        'condominium_stats',
        `/condominium/${ctx.session.condominiumId}/stats`,
      );
    }
  }
}

export function maybeWrite(ctx: LoadContext): void {
  if (!ctx.writeEnabled) return;
  if (!ctx.session.condominiumId) {
    throw new Error(
      'LOAD_TEST_WRITE=true exige um usuário com condomínio ativo',
    );
  }

  const suffix = `${__VU}-${__ITER}`;
  const res = http.post(
    `${ctx.baseUrl}/request`,
    JSON.stringify({
      title: `LOADTEST_${ctx.testId}-${suffix}`,
      description: `Carga sintética ${ctx.testId} VU ${__VU}`,
      area: 'HYDRAULIC',
      condominiumId: ctx.session.condominiumId,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'request_create' },
    },
  );

  check(res, {
    'request_create 201': (r) => r.status === 201,
  });
}
