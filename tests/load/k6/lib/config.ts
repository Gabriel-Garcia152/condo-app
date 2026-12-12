export interface LoadConfig {
  baseUrl: string;
  email: string;
  password: string;
  testId: string;
}

export function loadConfig(): LoadConfig {
  const baseUrl = (__ENV.BASE_URL ?? 'http://localhost:3000').replace(
    /\/$/,
    '',
  );
  const email = __ENV.LOAD_TEST_EMAIL;
  const password = __ENV.LOAD_TEST_PASSWORD;
  const testId = __ENV.TEST_ID;

  if (!email || !password) {
    throw new Error('Defina LOAD_TEST_EMAIL e LOAD_TEST_PASSWORD');
  }
  if (!testId) {
    throw new Error('Defina TEST_ID (gerado pelo scripts/run-k6.mjs)');
  }

  return {
    baseUrl,
    email,
    password,
    testId,
  };
}

export const commonThresholds = {
  http_req_failed: ['rate<0.01'],
  http_req_duration: ['p(95)<500'],
};
