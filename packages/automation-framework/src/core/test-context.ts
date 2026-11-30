import { randomUUID } from 'crypto';
import type { AutomationConfig } from '../config/config.loader';
import { DEFAULT_TEST_PROFILE, type TestProfile } from './test-profile';

export function stringifyContextValue(value: unknown): string {
  if (value === undefined) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint' ||
    typeof value === 'symbol'
  ) {
    return value.toString();
  }
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'function') {
    return value.name || 'function';
  }
  return JSON.stringify(value);
}

export class TestContext {
  readonly runId: string;
  readonly prefix: string;
  readonly emailPrefix: string;
  readonly suite: string;
  readonly profile: TestProfile;
  testCase: string;
  correlationId: string;

  private readonly vars = new Map<string, unknown>();

  constructor(
    config: AutomationConfig,
    suite: string,
    profile: TestProfile = DEFAULT_TEST_PROFILE,
  ) {
    this.runId = config.runId;
    this.prefix = config.prefix;
    this.emailPrefix = config.emailPrefix;
    this.suite = suite;
    this.profile = profile;
    this.testCase = 'setup';
    this.correlationId = randomUUID();
  }

  beginTest(name: string): void {
    this.testCase = name;
    this.correlationId = randomUUID();
    this.vars.clear();
    this.set('runId', this.runId);
    this.set('prefix', this.prefix);
    this.set('emailPrefix', this.emailPrefix);
  }

  set(key: string, value: unknown): void {
    this.vars.set(key, value);
  }

  get<T>(key: string): T | undefined {
    return this.vars.get(key) as T | undefined;
  }

  resolve(template: string): string {
    return template.replace(
      /\{\{\s*ctx\.([a-zA-Z0-9_]+)\s*\}\}/g,
      (_match, key: string) => {
        return stringifyContextValue(this.vars.get(key));
      },
    );
  }
}
