export interface OpenApiMediaType {
  schema?: unknown;
}

export interface OpenApiResponse {
  content?: Record<string, OpenApiMediaType>;
}

export interface OpenApiOperation {
  responses?: Record<string, OpenApiResponse>;
  parameters?: Array<{
    in?: string;
    name?: string;
    required?: boolean;
  }>;
  requestBody?: {
    required?: boolean;
    content?: Record<string, OpenApiMediaType>;
  };
}

export interface OpenApiDocument {
  paths?: Record<string, unknown>;
  components?: { schemas?: Record<string, unknown> };
}

export function findJsonResponsesWithoutSchema(
  document: OpenApiDocument,
): string[] {
  const missing: string[] = [];
  const methods = new Set([
    'get',
    'post',
    'put',
    'patch',
    'delete',
    'options',
    'head',
    'trace',
  ]);
  for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
    if (!isObject(pathItem)) continue;
    for (const [method, rawOperation] of Object.entries(pathItem)) {
      if (!methods.has(method.toLowerCase()) || !isObject(rawOperation))
        continue;
      const operation = rawOperation as OpenApiOperation;
      for (const [status, response] of Object.entries(
        operation.responses ?? {},
      )) {
        if (!response?.content) continue;
        for (const [contentType, media] of Object.entries(response.content)) {
          if (
            (contentTypeBase(contentType) === 'application/json' ||
              contentTypeBase(contentType).endsWith('+json')) &&
            media?.schema === undefined
          ) {
            missing.push(
              `${method.toUpperCase()} ${path} response ${status} (${contentType})`,
            );
          }
        }
      }
    }
  }
  return missing;
}

export interface ContractCheck {
  operation: string;
  status: number;
  expectedContentType: string | undefined;
  actualContentType: string;
  schemaValidated: boolean;
  violations: string[];
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function contentTypeBase(value: string): string {
  return value.split(';')[0]?.trim().toLowerCase() ?? '';
}

function responseForStatus(
  responses: Record<string, OpenApiResponse> | undefined,
  status: number,
): OpenApiResponse | undefined {
  if (!responses) return undefined;
  const exact = responses[String(status)];
  if (exact) return exact;
  const wildcard = responses[`${String(status)[0]}XX`];
  if (wildcard) return wildcard;
  return responses.default;
}

class SchemaValidator {
  constructor(private readonly schemas: Record<string, unknown>) {}

  validate(value: unknown, schema: unknown, path = '$'): string[] {
    if (schema === undefined || schema === null || schema === true) {
      return [];
    }
    if (typeof schema !== 'object') {
      return [];
    }

    const node = schema as JsonObject;

    if (typeof node.$ref === 'string') {
      const resolved = this.resolveRef(node.$ref);
      if (resolved === undefined) return [];
      const siblings = { ...node };
      delete siblings.$ref;
      return [
        ...this.validate(value, resolved, path),
        ...(Object.keys(siblings).length
          ? this.validate(value, siblings, path)
          : []),
      ];
    }

    if (value === null) {
      return node.nullable === true
        ? []
        : [`${path}: valor nulo não permitido`];
    }

    const violations: string[] = [];
    const allOf = node.allOf;
    if (Array.isArray(allOf)) {
      for (const item of allOf) {
        violations.push(...this.validate(value, item, path));
      }
    }
    for (const key of ['oneOf', 'anyOf'] as const) {
      const options = node[key];
      if (!Array.isArray(options) || options.length === 0) continue;
      const results = options.map((option) =>
        this.validate(value, option, path),
      );
      if (!results.some((result) => result.length === 0)) {
        violations.push(`${path}: valor não corresponde a ${key}`);
      }
    }

    const type = node.type;
    if (typeof type === 'string') {
      violations.push(...this.validateType(value, type, path));
    }

    if (Array.isArray(node.enum)) {
      const serialized = JSON.stringify(node.enum);
      if (!serialized.includes(JSON.stringify(value))) {
        violations.push(`${path}: valor fora do enum`);
      }
    }

    if (typeof value === 'string') {
      const length = value.length;
      if (typeof node.minLength === 'number' && length < node.minLength) {
        violations.push(`${path}: string menor que minLength`);
      }
      if (typeof node.maxLength === 'number' && length > node.maxLength) {
        violations.push(`${path}: string maior que maxLength`);
      }
    }

    if (typeof value === 'number') {
      if (typeof node.minimum === 'number' && value < node.minimum) {
        violations.push(`${path}: número abaixo do mínimo`);
      }
      if (typeof node.maximum === 'number' && value > node.maximum) {
        violations.push(`${path}: número acima do máximo`);
      }
    }

    if (
      (type === 'object' || node.properties !== undefined) &&
      isObject(value)
    ) {
      const properties = isObject(node.properties) ? node.properties : {};
      const required = Array.isArray(node.required) ? node.required : [];
      for (const key of required) {
        if (typeof key === 'string' && !(key in value)) {
          violations.push(`${path}: campo obrigatório ausente "${key}"`);
        }
      }
      for (const [key, propertySchema] of Object.entries(properties)) {
        if (key in value) {
          violations.push(
            ...this.validate(value[key], propertySchema, `${path}.${key}`),
          );
        }
      }
      if (node.additionalProperties === false) {
        for (const key of Object.keys(value)) {
          if (!(key in properties)) {
            violations.push(`${path}: campo não declarado "${key}"`);
          }
        }
      }
    }

    if (type === 'array' && Array.isArray(value)) {
      const items = node.items;
      if (items !== undefined) {
        value.forEach((entry, index) => {
          violations.push(...this.validate(entry, items, `${path}[${index}]`));
        });
      }
    }

    return violations;
  }

  private validateType(value: unknown, type: string, path: string): string[] {
    switch (type) {
      case 'string':
        return typeof value === 'string' ? [] : [`${path}: esperado string`];
      case 'number':
        return typeof value === 'number' && Number.isFinite(value)
          ? []
          : [`${path}: esperado number`];
      case 'integer':
        return typeof value === 'number' && Number.isInteger(value)
          ? []
          : [`${path}: esperado integer`];
      case 'boolean':
        return typeof value === 'boolean' ? [] : [`${path}: esperado boolean`];
      case 'array':
        return Array.isArray(value) ? [] : [`${path}: esperado array`];
      case 'object':
        return isObject(value) ? [] : [`${path}: esperado object`];
      case 'null':
        return value === null ? [] : [`${path}: esperado null`];
      default:
        return [];
    }
  }

  private resolveRef(ref: string): unknown {
    const prefix = '#/components/schemas/';
    if (!ref.startsWith(prefix)) return undefined;
    return this.schemas[ref.slice(prefix.length)];
  }
}

interface CompiledPath {
  template: string;
  parameterCount: number;
  operations: Record<string, OpenApiOperation>;
}

export class ContractValidator {
  private readonly paths: CompiledPath[];
  private readonly schemas: Record<string, unknown>;
  private readonly schemaValidator: SchemaValidator;

  constructor(document: OpenApiDocument) {
    this.schemas = document.components?.schemas ?? {};
    this.schemaValidator = new SchemaValidator(this.schemas);
    this.paths = Object.entries(document.paths ?? {})
      .flatMap(([template, operations]) => {
        if (!operations) return [];
        return [
          {
            template,
            parameterCount: (template.match(/\{/g) ?? []).length,
            operations: operations as Record<string, OpenApiOperation>,
          },
        ];
      })
      .sort((a, b) => a.parameterCount - b.parameterCount);
  }

  match(method: string, path: string): OpenApiOperation | undefined {
    const operation = this.find(path);
    return operation?.operations[method.toLowerCase()];
  }

  check(
    method: string,
    path: string,
    status: number,
    responseHeaders: Record<string, unknown>,
    body: unknown,
  ): ContractCheck | undefined {
    const matched = this.find(path);
    if (!matched) {
      return undefined;
    }

    const operation = matched.operations[method.toLowerCase()];
    if (!operation) {
      return undefined;
    }

    const operationKey = `${method.toUpperCase()} ${matched.template}`;
    const rawContentType = responseHeaders['content-type'];
    const actualContentType = contentTypeBase(
      typeof rawContentType === 'string' ? rawContentType : '',
    );
    const response = responseForStatus(operation.responses, status);
    const content = response?.content ?? {};
    const expectedContentTypes = Object.keys(content).map(contentTypeBase);
    const expectedContentType = expectedContentTypes[0];

    const violations: string[] = [];
    if (expectedContentTypes.length > 0) {
      const matches = expectedContentTypes.some(
        (expected) =>
          expected === actualContentType ||
          (expected === 'application/json' &&
            actualContentType.endsWith('+json')),
      );
      if (!matches) {
        violations.push(
          `content-type ${actualContentType || '(ausente)'} não corresponde a ${expectedContentTypes.join(', ')}`,
        );
      }
    }

    let schemaValidated = false;
    const schema = content['application/json']?.schema;
    if (
      schema !== undefined &&
      (actualContentType === 'application/json' ||
        actualContentType.endsWith('+json'))
    ) {
      schemaValidated = true;
      violations.push(
        ...this.schemaValidator
          .validate(body, schema)
          .map((violation) => `${operationKey} ${violation}`),
      );
    }

    return {
      operation: operationKey,
      status,
      expectedContentType,
      actualContentType,
      schemaValidated,
      violations,
    };
  }

  private find(path: string): CompiledPath | undefined {
    const normalized = path.split('?')[0]?.replace(/^\/+|\/+$/g, '') ?? '';
    for (const candidate of this.paths) {
      const source = candidate.template
        .replace(/^\//, '')
        .replace(/\{[^}]+\}/g, '[^/]+');
      if (new RegExp(`^/${source}/?$`).test(`/${normalized}`)) {
        return candidate;
      }
    }
    return undefined;
  }
}
