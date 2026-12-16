import { check } from 'k6';
import http from 'k6/http';
import { loadConfig } from './config.ts';

export interface Session {
  accessToken: string;
  refreshToken?: string;
  role?: string;
  condominiumId?: string;
  requestId?: string;
}

interface MeResponse {
  role?: string;
  condominiumId?: string | null;
}

interface MembershipSummary {
  condominiumId: string;
}

interface RequestSummary {
  id: string;
}

export function setup(): Session {
  const cfg = loadConfig();

  const login = http.post(
    `${cfg.baseUrl}/auth/login`,
    JSON.stringify({ email: cfg.email, password: cfg.password }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'auth_login' },
    },
  );

  check(login, { 'login 200': (res) => res.status === 200 });

  if (login.status !== 200) {
    throw new Error(
      `Login falhou (${login.status}): ${String(login.body).slice(0, 300)}`,
    );
  }

  const accessToken = login.cookies['auth-token']?.[0]?.value;
  const refreshToken = login.cookies['auth-refresh-token']?.[0]?.value;

  if (!accessToken) {
    throw new Error('Login não retornou o cookie auth-token');
  }

  const me = http.get(`${cfg.baseUrl}/users/me`, {
    tags: { endpoint: 'users_me' },
  });
  const meBody =
    me.status === 200 ? (me.json() as unknown as MeResponse) : undefined;

  let condominiumId = meBody?.condominiumId ?? undefined;
  if (!condominiumId) {
    const memberships = http.get(`${cfg.baseUrl}/users/me/condominiums`, {
      tags: { endpoint: 'me_condominiums' },
    });
    if (memberships.status === 200) {
      const list = memberships.json() as unknown as MembershipSummary[];
      condominiumId = list[0]?.condominiumId;
    }
  }

  const requests = http.get(`${cfg.baseUrl}/request`, {
    tags: { endpoint: 'request_list' },
  });
  const requestId =
    requests.status === 200
      ? (requests.json() as unknown as RequestSummary[])[0]?.id
      : undefined;

  return {
    accessToken,
    refreshToken,
    role: meBody?.role,
    condominiumId,
    requestId,
  };
}

export function applySession(session: Session, baseUrl: string): void {
  const jar = http.cookieJar();
  jar.set(baseUrl, 'auth-token', session.accessToken, { path: '/' });
  if (session.refreshToken) {
    jar.set(baseUrl, 'auth-refresh-token', session.refreshToken, { path: '/' });
  }
}
