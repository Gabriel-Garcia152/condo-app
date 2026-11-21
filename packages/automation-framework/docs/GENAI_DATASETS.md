# Datasets para geração assistida

Datasets são casos de teste declarativos em JSON ou CSV, validados por um schema antes do uso.

## Estrutura

Cada caso possui:

```json
{
  "id": "senha-invalida",
  "description": "Senha incorreta para e-mail válido",
  "endpoint": "/auth/login",
  "method": "POST",
  "input": { "email": "{{ctx.adminEmail}}" },
  "expected": { "status": 401, "assertions": ["status == 401"] }
}
```

O schema define `id`, campos obrigatórios e `allowedStatuses`:

```json
{
  "id": "auth-login-cases",
  "required": ["id", "description", "endpoint", "method", "input", "expected"],
  "allowedStatuses": [200, 400, 401, 403]
}
```

## Variáveis de contexto

`{{ctx.chave}}` é resolvido por `TestContext`/`DataProvider.resolve` usando valores como `runId`, `prefix`, `emailPrefix`, `adminEmail` e `seedPassword`, além de IDs registrados pela própria spec.

## CSV

Para CSV, use `input_json`, `expected_status` e `assertions_json` como colunas. Aspas duplas escapadas (`""`) são suportadas.

## Validação

```bash
npm run test:datasets
npm run -w @condo-app/automation-framework dataset:validate
```

`createDefaultDataProvider()` retorna um provider apontando para os arquivos já compilados em `dist/data`, utilizáveis diretamente nas specs.
