import { sleep } from 'k6';
import { applySession, setup as authSetup } from '../lib/auth.ts';
import type { Session } from '../lib/auth.ts';
import { loadConfig } from '../lib/config.ts';
import { exerciseReads, maybeWrite } from '../lib/http.ts';
import { handleSummary as writeSummary } from '../lib/summary.ts';

const targetVUs = Number(__ENV.LOAD_TEST_VUS ?? 50);
if (!Number.isInteger(targetVUs) || targetVUs < 1 || targetVUs > 200) {
  throw new Error('LOAD_TEST_VUS deve ser um inteiro entre 1 e 200');
}

export const options = {
  scenarios: {
    read_load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: targetVUs },
        { duration: '10m', target: targetVUs },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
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

  const ctx = {
    baseUrl: cfg.baseUrl,
    testId: cfg.testId,
    session,
    writeEnabled: __ENV.LOAD_TEST_WRITE === 'true',
  };

  exerciseReads(ctx);

  if (ctx.writeEnabled && Math.random() < 0.1) {
    maybeWrite(ctx);
  }

  sleep(0.5 + Math.random());
}

export function handleSummary(data: unknown) {
  return writeSummary(data);
}
