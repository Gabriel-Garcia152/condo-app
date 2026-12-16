import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'path';
import { env } from './fixtures/env';

const repoRoot = resolve(__dirname, '..');

/**
 * Sobe API e front para os testes, a menos que E2E_BASE_URL aponte para um
 * ambiente já em execução. O Supabase local (Postgres + GoTrue) precisa estar
 * de pé antes, com migrations e seed aplicados (ver docs/testes-e2e.md).
 *
 * As variáveis vão no objeto `env` (e não inline no comando) para funcionar
 * igual no Windows e no Linux.
 */
const webServer = env.externalBaseUrl
  ? undefined
  : [
      {
        name: 'API',
        command: 'npm run -w @condo-app/api start',
        cwd: repoRoot,
        url: `${env.apiUrl}/health/ready`,
        reuseExistingServer: !env.isCI,
        timeout: 180_000,
        env: {
          ...(process.env as Record<string, string>),
          NODE_ENV: 'test',
          PORT: String(env.apiPort),
          CORS_ORIGIN: env.baseUrl,
          SWAGGER_ENABLED: 'false',
          STORAGE_DRIVER: 'local',
          UPLOAD_DIR: './uploads',
          LOCAL_PUBLIC_URL: `${env.apiUrl}/uploads`,
          // Mesmo throttle relaxado dos E2E da API: os testes logam várias
          // vezes por minuto a partir do mesmo IP.
          THROTTLE_SHORT_TTL_MS: '1000',
          THROTTLE_SHORT_LIMIT: '10000',
          THROTTLE_LONG_TTL_MS: '60000',
          THROTTLE_LONG_LIMIT: '100000',
        },
      },
      {
        name: 'Web',
        // Build de produção: o rewrite /api/* -> API é gravado no build.
        command: `npx next build && npx next start -p ${env.webPort}`,
        cwd: resolve(repoRoot, 'apps/web'),
        url: `${env.baseUrl}/login`,
        reuseExistingServer: !env.isCI,
        timeout: 300_000,
        env: {
          ...(process.env as Record<string, string>),
          API_URL: env.apiUrl,
          NEXT_TELEMETRY_DISABLED: '1',
        },
      },
    ];

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: env.isCI,
  retries: env.isCI ? 2 : 0,
  workers: env.isCI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: {
    baseURL: env.baseUrl,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    // E2E_EVIDENCE=1 tira screenshot do estado final de todos os testes
    // (usado para gerar docs/evidencias/e2e); padrão: só em falha.
    screenshot: process.env.E2E_EVIDENCE ? 'on' : 'only-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /.*\.setup\.ts/,
      teardown: 'cleanup',
    },
    {
      name: 'cleanup',
      testMatch: /.*\.teardown\.ts/,
    },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
  ],
  webServer,
});
