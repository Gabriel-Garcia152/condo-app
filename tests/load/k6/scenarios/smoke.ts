import { sleep } from 'k6';
import { applySession, setup as authSetup } from '../lib/auth.ts';
import type { Session } from '../lib/auth.ts';
import { commonThresholds, loadConfig } from '../lib/config.ts';
import { exerciseReads, get } from '../lib/http.ts';
import { handleSummary as writeSummary } from '../lib/summary.ts';

export const options = {
  vus: 1,
  duration: '30s',
  thresholds: {
    ...commonThresholds,
    checks: ['rate>0.99'],
    'http_req_duration{endpoint:health_ready}': ['p(95)<300'],
  },
};

export function setup(): Session {
  return authSetup();
}

export default function (session: Session) {
  const cfg = loadConfig();
  applySession(session, cfg.baseUrl);

  const ctx = {
    baseUrl: cfg.baseUrl,
    testId: cfg.testId,
    session,
    writeEnabled: false,
  };

  get(ctx, 'health_live', '/health/live');
  get(ctx, 'health_ready', '/health/ready');
  exerciseReads(ctx);

  sleep(1);
}

export function handleSummary(data: unknown) {
  return writeSummary(data);
}
