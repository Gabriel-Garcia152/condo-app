import type { AutomationConfig } from '../config/config.loader';
import { logEvent } from './logger';
import { ContractValidator } from './contract-validator';
import type { Logger } from 'pino';
import type { TestContext } from './test-context';

export interface HttpResponse {
  status: number;
  headers: Record<string, unknown>;
  body: any;
  text?: string;
}

export interface HttpTest extends PromiseLike<HttpResponse> {
  query(params: Record<string, unknown>): HttpTest;
  send(data: unknown): HttpTest;
  field(name: string, value: string): HttpTest;
  attach(field: string, file: unknown, options?: unknown): HttpTest;
  redirects(count: number): HttpTest;
  expect(...args: unknown[]): HttpTest;
}

export interface HttpAgent {
  get(path: string): HttpTest;
  post(path: string): HttpTest;
  put(path: string): HttpTest;
  patch(path: string): HttpTest;
  delete(path: string): HttpTest;
}

export interface RequestManagerConfig {
  config: AutomationConfig;
  logger: Logger;
  context: TestContext;
  contract?: ContractValidator;
  contractMode?: 'warn' | 'enforce';
}

interface RequestMeta {
  queryFields: string[];
  bodyFields: string[];
  requestContentType?: string;
}

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);
const CHAIN_METHODS = new Set([
  'query',
  'send',
  'field',
  'attach',
  'redirects',
  'expect',
]);
const INSTRUMENTED = Symbol('automation.instrumented');

export class RequestManager {
  private static instance?: RequestManager;

  private config?: AutomationConfig;
  private logger?: Logger;
  private context?: TestContext;
  private contract?: ContractValidator;
  private contractMode: 'warn' | 'enforce' = 'warn';
  private readonly agents = new Map<string, HttpAgent>();
  private readonly instrumentedAgents = new Map<string, HttpAgent>();
  private activeAgent = 'anonymous';

  private constructor(config?: RequestManagerConfig) {
    if (config) {
      this.applyConfig(config);
    }
  }

  static getInstance(config?: RequestManagerConfig): RequestManager {
    if (!this.instance) {
      this.instance = new RequestManager(config);
    }
    return this.instance;
  }

  static configure(config: RequestManagerConfig): RequestManager {
    const manager = this.getInstance();
    manager.applyConfig(config);
    return manager;
  }

  static reset(): void {
    this.instance = undefined;
  }

  applyConfig(config: RequestManagerConfig): void {
    this.config = config.config;
    this.logger = config.logger;
    this.context = config.context;
    this.contract = config.contract;
    this.contractMode = config.contractMode ?? 'warn';
    this.agents.clear();
    this.instrumentedAgents.clear();
    this.activeAgent = 'anonymous';
  }

  setContext(context: TestContext): void {
    this.context = context;
  }

  registerAgent(name: string, agent: HttpAgent): HttpAgent {
    this.agents.set(name, agent);
    this.instrumentedAgents.delete(name);
    return this.as(name);
  }

  as(name: string): HttpAgent {
    this.activeAgent = name;
    const cached = this.instrumentedAgents.get(name);
    if (cached) {
      return cached;
    }

    const agent = this.agents.get(name);
    if (!agent) {
      throw new Error(`Agente "${name}" não registrado no RequestManager`);
    }

    const wrapped = this.instrumentAgent(agent, name);
    this.instrumentedAgents.set(name, wrapped);
    return wrapped;
  }

  request(method: keyof HttpAgent, path: string, agentName?: string): HttpTest {
    return this.as(agentName ?? this.activeAgent)[method](path);
  }

  private details(agentName: string, method: string, path: string) {
    return {
      agent: agentName,
      http: { method, path },
      testCase: this.context?.testCase ?? 'setup',
      correlationId: this.context?.correlationId ?? this.config?.runId,
    };
  }

  private instrumentAgent(agent: HttpAgent, name: string): HttpAgent {
    return new Proxy(agent, {
      get: (target, property) => {
        if (property === INSTRUMENTED) {
          return true;
        }
        const value: unknown = Reflect.get(target, property);
        if (typeof property !== 'string' || !HTTP_METHODS.has(property)) {
          return typeof value === 'function'
            ? (value as (...args: unknown[]) => unknown).bind(target)
            : value;
        }
        if (typeof value !== 'function') {
          return value;
        }
        const method = value as (path: string) => HttpTest;
        return (path: string): HttpTest => {
          const startedAt = Date.now();
          logEvent(this.logger as Logger, 'request', {
            ...this.details(name, property, path),
          });
          return this.instrumentTest(
            method.call(target, path),
            name,
            property,
            path,
            startedAt,
            { queryFields: [], bodyFields: [] },
          );
        };
      },
    });
  }

  private instrumentTest(
    test: HttpTest,
    agentName: string,
    method: string,
    path: string,
    startedAt: number,
    meta: RequestMeta,
  ): HttpTest {
    if ((test as unknown as Record<symbol, boolean>)[INSTRUMENTED]) {
      return test;
    }

    return new Proxy(test, {
      get: (target, property) => {
        if (property === INSTRUMENTED) {
          return true;
        }
        if (property === 'then') {
          return (
            onFulfilled?:
              | ((
                  value: HttpResponse,
                ) => HttpResponse | PromiseLike<HttpResponse>)
              | null,
            onRejected?: ((reason: unknown) => never) | null,
          ) =>
            Promise.resolve(target).then(
              (response) => {
                const contract = this.contract?.check(
                  method,
                  path,
                  response.status,
                  response.headers,
                  response.body,
                );
                const rawContentType = response.headers['content-type'];
                const responseContentType =
                  typeof rawContentType === 'string'
                    ? rawContentType.split(';')[0]
                    : '';
                logEvent(this.logger as Logger, 'response', {
                  ...this.details(agentName, method, path),
                  status: response.status,
                  contentType: responseContentType,
                  requestContentType: meta.requestContentType,
                  queryFields: meta.queryFields,
                  bodyFields: meta.bodyFields,
                  durationMs: Date.now() - startedAt,
                });

                if (contract) {
                  logEvent(this.logger as Logger, 'contract', {
                    ...this.details(agentName, method, path),
                    operation: contract.operation,
                    status: response.status,
                    outcome:
                      contract.violations.length === 0 ? 'passed' : 'failed',
                    expectedContentType: contract.expectedContentType,
                    actualContentType: contract.actualContentType,
                    schemaValidated: contract.schemaValidated,
                    requestContentType: meta.requestContentType,
                    queryFields: meta.queryFields,
                    bodyFields: meta.bodyFields,
                    violations: contract.violations.slice(0, 10),
                  });
                } else if (this.contract && this.contractMode === 'enforce') {
                  logEvent(this.logger as Logger, 'contract', {
                    ...this.details(agentName, method, path),
                    outcome: 'failed',
                    schemaValidated: false,
                    violations: ['Operação ausente do contrato OpenAPI'],
                  });
                  throw new Error(
                    `Operação ${method.toUpperCase()} ${path} ausente do contrato OpenAPI`,
                  );
                }

                if (
                  contract &&
                  contract.violations.length > 0 &&
                  this.contractMode === 'enforce'
                ) {
                  throw new Error(
                    `Contrato OpenAPI violado em ${contract.operation}: ${contract.violations.join('; ')}`,
                  );
                }

                return onFulfilled ? onFulfilled(response) : response;
              },
              (error: unknown) => {
                logEvent(this.logger as Logger, 'response', {
                  ...this.details(agentName, method, path),
                  outcome: 'failed',
                  error: error instanceof Error ? error.message : String(error),
                });
                if (onRejected) {
                  return onRejected(error);
                }
                throw error;
              },
            );
        }

        const value: unknown = Reflect.get(target, property);
        if (typeof value !== 'function') {
          return value;
        }
        if (!CHAIN_METHODS.has(String(property))) {
          return (value as (...args: unknown[]) => unknown).bind(target);
        }
        const chain = value as (...args: unknown[]) => HttpTest;
        return (...args: unknown[]): HttpTest => {
          if (property === 'expect' && typeof args[0] === 'number') {
            logEvent(this.logger as Logger, 'assertion', {
              ...this.details(agentName, method, path),
              expectedStatus: args[0],
            });
          }
          return this.instrumentTest(
            chain.apply(target, args),
            agentName,
            method,
            path,
            startedAt,
            this.nextMeta(String(property), args, meta),
          );
        };
      },
    });
  }

  private nextMeta(
    property: string,
    args: unknown[],
    meta: RequestMeta,
  ): RequestMeta {
    const fieldsOf = (value: unknown): string[] =>
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.keys(value)
        : [];

    if (property === 'query') {
      return {
        ...meta,
        queryFields: [...new Set([...meta.queryFields, ...fieldsOf(args[0])])],
      };
    }
    if (property === 'send') {
      return {
        ...meta,
        requestContentType: 'application/json',
        bodyFields: fieldsOf(args[0]),
      };
    }
    if (property === 'field' || property === 'attach') {
      return {
        ...meta,
        requestContentType: 'multipart/form-data',
        bodyFields: [
          ...new Set([
            ...meta.bodyFields,
            typeof args[0] === 'string' ? args[0] : '',
          ]),
        ],
      };
    }
    return meta;
  }
}
