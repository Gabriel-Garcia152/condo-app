import { sleep } from 'k6';
import { applySession, setup as authSetup } from '../lib/auth.ts';
import type { Session } from '../lib/auth.ts';
import { loadConfig } from '../lib/config.ts';
import { exerciseReads } from '../lib/http.ts';
import { handleSummary as writeSummary } from '../lib/summary.ts';

export const options = {
  scenarios: {
    stress: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 100 },
        { duration: '3m', target: 200 },
        { duration: '2m', target: 200 },
        { duration: '2m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<1500'],
    checks: ['rate>0.98'],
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

  sleep(0.5 + Math.random());
}

export function handleSummary(data: unknown) {
  return writeSummary(data);
}
