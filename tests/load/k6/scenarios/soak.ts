import { sleep } from 'k6';
import { applySession, setup as authSetup } from '../lib/auth.ts';
import type { Session } from '../lib/auth.ts';
import { loadConfig } from '../lib/config.ts';
import { exerciseReads } from '../lib/http.ts';
import { handleSummary as writeSummary } from '../lib/summary.ts';

export const options = {
  scenarios: {
    soak: {
      executor: 'constant-vus',
      vus: 20,
      duration: '2h',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.005'],
    http_req_duration: ['p(95)<800'],
    checks: ['rate>0.99'],
  },
};

export function setup(): Session {
  return authSetup();
}

export default function (session: Session) {
  const cfg = loadConfig();
  applySession(session, cfg.baseUrl);

  exerciseReads({
    baseUrl: cfg.baseUrl,
    testId: cfg.testId,
    session,
    writeEnabled: false,
  });

  sleep(1 + Math.random());
}

export function handleSummary(data: unknown) {
  return writeSummary(data);
}
