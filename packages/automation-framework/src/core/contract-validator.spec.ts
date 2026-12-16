import { ContractValidator, type OpenApiDocument } from './contract-validator';

const document: OpenApiDocument = {
  paths: {
    '/users/me': {
      get: {
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/User' },
              },
            },
          },
        },
      },
    },
    '/users/{id}': {
      get: {
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/User' },
              },
            },
          },
        },
      },
    },
    '/users/{id}/avatar': {
      patch: {
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/User' },
              },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      User: {
        type: 'object',
        required: ['id', 'name', 'role'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          role: { type: 'string', enum: ['ADMIN', 'RESIDENT'] },
          phone: { type: 'string', nullable: true },
          memberships: {
            type: 'array',
            items: {
              type: 'object',
              required: ['condominiumId'],
              properties: { condominiumId: { type: 'string' } },
            },
          },
        },
      },
    },
  },
};

const headers = { 'content-type': 'application/json; charset=utf-8' };

describe('ContractValidator', () => {
  const validator = new ContractValidator(document);

  it('resolves literal paths before parameterized ones', () => {
    expect(validator.match('get', '/users/me')?.responses).toHaveProperty(
      '200',
    );
    expect(validator.match('get', '/users/123')?.responses).toHaveProperty(
      '200',
    );
    expect(validator.match('get', '/unknown')).toBeUndefined();
  });

  it('accepts a response that matches the OpenAPI schema', () => {
    const check = validator.check('get', '/users/123?x=1', 200, headers, {
      id: '123',
      name: 'Maria',
      role: 'RESIDENT',
      phone: null,
      memberships: [{ condominiumId: 'condo-1' }],
    });

    expect(check).toMatchObject({
      operation: 'GET /users/{id}',
      schemaValidated: true,
      violations: [],
    });
  });

  it('reports missing required fields, invalid enums and wrong types', () => {
    const check = validator.check('get', '/users/123', 200, headers, {
      id: 10,
      role: 'WORKER',
      phone: 42,
      memberships: [{}],
    });

    expect(check?.violations).toEqual(
      expect.arrayContaining([
        expect.stringContaining('campo obrigatório ausente "name"'),
        expect.stringContaining('esperado string'),
        expect.stringContaining('valor fora do enum'),
        expect.stringContaining('campo obrigatório ausente "condominiumId"'),
      ]),
    );
  });

  it('reports a content-type mismatch even without a body schema', () => {
    const check = validator.check(
      'get',
      '/users/me',
      200,
      {
        'content-type': 'text/plain',
      },
      'ok',
    );

    expect(check?.violations).toEqual([
      expect.stringContaining('content-type text/plain'),
    ]);
  });

  it('skips schema validation when the operation has no content', () => {
    const minimal = new ContractValidator({
      paths: { '/health/live': { get: { responses: { '204': {} } } } },
    });
    const check = minimal.check('get', '/health/live', 204, {}, undefined);

    expect(check).toMatchObject({
      operation: 'GET /health/live',
      schemaValidated: false,
      violations: [],
    });
  });
});
