import { expect } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import {
  CleanupRegistry,
  ContractValidator,
  findJsonResponsesWithoutSchema,
  RequestManager,
  SoftAssertions,
  TestContext,
  assertAutomationEnvironment,
  createExecutionLogger,
  createSoftAssertions,
  DEFAULT_TEST_PROFILE,
  ensurePreconditions,
  loadAutomationConfig,
  logEvent,
  type AutomationConfig,
  type HttpAgent,
  type Logger,
  type TestProfile,
} from '@condo-app/automation-framework';
import { createE2eApp } from '../helpers/e2e-app';
import { assertSeedData } from '../helpers/auth';
import {
  cleanupE2eData,
  getE2eContext,
  type E2eContext,
} from '../helpers/e2e-context';
import { createE2eFixture, type E2eFixture } from '../helpers/e2e-fixture';
import { SEED_PASSWORD, SEED_USERS } from '../e2e-env';

export interface E2eSuite {
  app: INestApplication<App>;
  server: App;
  config: AutomationConfig;
  logger: Logger;
  db: E2eContext;
  ctx: TestContext;
  request: RequestManager;
  cleanupRegistry: CleanupRegistry;
  profile: TestProfile;
  newAgent(name: string): HttpAgent;
  soft(): SoftAssertions;
  fixture?: E2eFixture;
}

export interface E2eSuiteOptions extends Partial<TestProfile> {
  fixture?: boolean;
  seed?: boolean;
}

export function setupE2eSuite(
  name: string,
  options: { fixture: true } & E2eSuiteOptions,
): E2eSuite & { fixture: E2eFixture };
export function setupE2eSuite(
  name: string,
  options?: E2eSuiteOptions,
): E2eSuite;
export function setupE2eSuite(
  name: string,
  options: E2eSuiteOptions = {},
): E2eSuite {
  const state = {} as E2eSuite;
  const profile: TestProfile = {
    tier: options.tier ?? DEFAULT_TEST_PROFILE.tier,
    speed: options.speed ?? DEFAULT_TEST_PROFILE.speed,
  };
  let logger: Logger;

  state.newAgent = (agentName: string): HttpAgent => {
    const agent = request.agent(state.server) as unknown as HttpAgent;
    return state.request.registerAgent(agentName, agent);
  };

  state.soft = (): SoftAssertions => createSoftAssertions(logger, state.ctx);

  beforeAll(async () => {
    const config = loadAutomationConfig({ generateRunId: false });
    const context = new TestContext(config, name, profile);
    logger = createExecutionLogger(config, {
      suite: name,
      tier: profile.tier,
      speed: profile.speed,
    });
    const { app, server, openApiDocument } = await createE2eApp();
    const missingSchemas = findJsonResponsesWithoutSchema(openApiDocument);
    if (missingSchemas.length > 0) {
      await app.close();
      throw new Error(
        `OpenAPI possui respostas JSON sem schema:\n${missingSchemas.join('\n')}`,
      );
    }
    const manager = RequestManager.configure({
      config,
      logger,
      context,
      contract: new ContractValidator(openApiDocument),
      contractMode: 'enforce',
    });
    const registry = new CleanupRegistry(logger);
    const db = getE2eContext(app);

    Object.assign(state, {
      app,
      server,
      config,
      logger,
      db,
      ctx: context,
      request: manager,
      cleanupRegistry: registry,
      profile,
    });

    manager.registerAgent('anonymous', request.agent(server));

    logEvent(logger, 'test.start', {
      testCase: `${name}.setup`,
      correlationId: context.correlationId,
      tier: profile.tier,
      speed: profile.speed,
    });

    await ensurePreconditions({
      validateEnvironment: assertAutomationEnvironment,
      assertSeed:
        options.seed === false ? undefined : () => assertSeedData(db.prisma),
      installFixture: options.fixture
        ? async () => {
            state.fixture = await createE2eFixture(server, manager);
          }
        : undefined,
    });
  });

  beforeEach(() => {
    const testCase = expect.getState().currentTestName ?? name;
    state.ctx.beginTest(testCase);
    state.ctx.set('adminEmail', SEED_USERS.admin);
    state.ctx.set('seedPassword', SEED_PASSWORD);
    logEvent(logger, 'test.start', {
      testCase,
      correlationId: state.ctx.correlationId,
      tier: profile.tier,
      speed: profile.speed,
    });
  });

  afterEach(async () => {
    const executed = await state.cleanupRegistry.run();
    logEvent(logger, 'test.end', {
      testCase: state.ctx.testCase,
      correlationId: state.ctx.correlationId,
      tier: profile.tier,
      speed: profile.speed,
      cleanups: executed,
    });
  });

  afterAll(async () => {
    if (!state.db) {
      return;
    }
    const result = await cleanupE2eData(state.db, {
      prefix: state.config.prefix,
      emailPrefix: state.config.emailPrefix,
    });
    logEvent(logger, 'cleanup', {
      testCase: `${name}.teardown`,
      tier: profile.tier,
      speed: profile.speed,
      details: result,
    });
    await state.app.close();
  });

  return state;
}
