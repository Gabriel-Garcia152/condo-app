# Datasets para geração assistida

Datasets são casos de teste declarativos em **JSON** ou **CSV**, validados por um schema antes do uso. Eles separam os dados da lógica da spec e permitem que casos propostos com apoio de IA passem por um gate verificável antes de entrar na suíte (ver [ADR-0007](../../../docs/adr/0007-declarative-datasets.md)).

## Onde ficam

| Caminho | Conteúdo |
|---------|----------|
| `src/data/datasets/` | Casos: `auth-login-cases.json`, `request-validation.csv` |
| `src/data/schemas/` | Schemas: `auth-login.schema.json`, `request-validation.schema.json` |
| `dist/data/` | Cópia gerada no `build` do pacote (é o que `createDefaultDataProvider()` lê) |

O `build` do pacote roda `tsc` e copia `src/data/datasets` e `src/data/schemas` para `dist/data`. Por isso, após editar um dataset, rode `npm run -w @condo-app/automation-framework build` (ou use os comandos da raiz, que já fazem o build).

## Estrutura de um caso

Cada caso segue `DatasetCase`:

```ts
interface DatasetCase {
  id: string;            // único no dataset
  description: string;
  endpoint: string;      // ex.: "/auth/login"
  method: string;        // "GET" | "POST" | ...
  input: Record<string, unknown>;
  expected: {
    status: number;
    assertions: string[]; // descrições legíveis; não são avaliadas automaticamente
  };
}
```

```json
{
  "id": "senha-invalida",
  "description": "Senha incorreta para e-mail válido",
  "endpoint": "/auth/login",
  "method": "POST",
  "input": { "email": "{{ctx.adminEmail}}", "password": "senha-errada" },
  "expected": { "status": 401, "assertions": ["status == 401"] }
}
```

> `expected.assertions` é **documentação do caso**; a spec normalmente verifica `expected.status` (e pode inspecionar o corpo). Não há avaliação automática das strings.

## Schema

Cada schema segue `DatasetSchema`:

```ts
interface DatasetSchema {
  id: string;
  required: string[];        // campos de DatasetCase que devem existir
  allowedStatuses?: number[]; // se definido, expected.status precisa estar na lista
  inputFields?: string[];     // se definido, input precisa conter cada campo
}
```

```json
{
  "id": "auth-login-cases",
  "required": ["id", "description", "endpoint", "method", "input", "expected"],
  "allowedStatuses": [200, 400, 401, 403]
}
```

## JSON e CSV

- **JSON:** um array de `DatasetCase`.
- **CSV:** a primeira linha é o cabeçalho, com as colunas:

| Coluna | Vai para |
|--------|----------|
| `id`, `description`, `endpoint`, `method` | campos homônimos |
| `input_json` | `input` (JSON embutido) |
| `expected_status` | `expected.status` (convertido para número) |
| `assertions_json` | `expected.assertions` (JSON embutido) |

O parser suporta campos entre aspas e aspas duplas escapadas (`""`). Exemplo de linha:

```csv
id,description,endpoint,method,input_json,expected_status,assertions_json
area-invalida,"Área inexistente","/request","POST","{""title"":""E2E"",""area"":""UNKNOWN""}",400,"[""status == 400""]"
```

## Variáveis de contexto

`DataProvider.resolve()` substitui `{{ctx.chave}}` em qualquer string do caso (inclusive objetos aninhados) usando o `TestContext`.

| Origem | Chaves |
|--------|--------|
| `beginTest` (automático) | `runId`, `prefix`, `emailPrefix` |
| `setupE2eSuite` (automático) | `adminEmail`, `seedPassword` |
| Spec/fixture (manual) | ex.: `condominiumId`, `requestId`, IDs criados pela própria spec |

A resolução usa `stringifyContextValue`: `undefined` → `""`, `null` → `"null"`, objetos → JSON. **Atenção:** uma chave inexistente vira string vazia silenciosamente, então confira os nomes.

## API do `DataProvider`

| Método | Descrição |
|--------|-----------|
| `load(file)` | Lê um dataset JSON ou CSV e devolve `DatasetCase[]` |
| `loadSchema(file)` | Lê um schema e devolve `DatasetSchema` |
| `validate(cases, schema)` | Retorna a lista de erros (vazia = válido) |
| `resolve(cases, ctx)` | Devolve uma cópia com `{{ctx.*}}` resolvido |
| `createDefaultDataProvider()` | Provider apontando para `dist/data` |

`validate()` verifica: campos de `required` presentes, `id` duplicado, `expected.status` em `allowedStatuses` e presença dos `inputFields` em `input`. Ele **não** valida tipos nem o conteúdo de `assertions`.

## Uso nas specs

```ts
import { createDefaultDataProvider } from '@condo-app/automation-framework';

const provider = createDefaultDataProvider();
const schema = provider.loadSchema('schemas/auth-login.schema.json');
const cases = provider.resolve(
  provider.load('datasets/auth-login-cases.json'),
  suite.ctx,
).filter((testCase) => testCase.id !== 'login-valido-admin');

expect(provider.validate(cases, schema)).toEqual([]);

for (const testCase of cases) {
  await suite.request
    .as('anonymous')
    .post(testCase.endpoint)
    .send(testCase.input)
    .expect(testCase.expected.status);
}
```

Para que o TCL registre a validação negativa (TCL5), emita `validation.dataset` após validar:

```ts
logEvent(suite.logger, 'validation.dataset', {
  testCase: suite.ctx.testCase,
  tier: suite.profile.tier,
  speed: suite.profile.speed,
  dataset: 'request-validation.csv',
  cases: cases.length,
});
```

## Validação

```bash
npm run test:datasets
npm run -w @condo-app/automation-framework dataset:validate
```

O CLI percorre os pares schema↔dataset conhecidos e imprime a contagem de casos; se houver erros, lista cada um e retorna código 1. Exemplos de erro:

```text
auth-login-cases.json: senha-invalida: campo obrigatório ausente "expected"
request-validation.csv: area-invalida: id duplicado
request-validation.csv: titulo-vazio: status 500 não permitido
```

## Datasets atuais

| Dataset | Schema | Casos | Uso |
|---------|--------|-------|-----|
| `auth-login-cases.json` | `auth-login.schema.json` | login válido/inválido, campos ausentes | `auth.regression.e2e-spec.ts` |
| `request-validation.csv` | `request-validation.schema.json` | 9 casos de validação de `/request` | `request-flow.regression.e2e-spec.ts` |

## Fluxo de geração assistida por IA

O registro completo — ferramenta, prompt e procedimento de revisão — está em [AI_USAGE.md](AI_USAGE.md). Resumo do fluxo:

1. **Propor** casos a partir do DTO/contrato do endpoint (campos obrigatórios, enums, limites, campos extras).
2. **Adicionar** ao dataset com `id` único e `method`/`endpoint` corretos.
3. **Passar pelo schema** (`npm run test:datasets`); ajustar até zerar os erros.
4. **Revisar** `expected.status` e as asserções contra o comportamento real da API.
5. **Rodar a spec** e confirmar que os casos passam; se um caso revelar um bug, corrija a API ou o caso — não relaxe o schema sem justificativa.

Guardrails: nada de dados pessoais reais, nada de segredos; use `{{ctx.*}}` para dados únicos; mantenha casos determinísticos e `id`s descritivos; casos gerados são propostas, não verdade — o schema e a revisão são o gate.

## Referências

- [`src/data/data-provider.ts`](../src/data/data-provider.ts)
- [`src/cli/validate-datasets.ts`](../src/cli/validate-datasets.ts)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [LOGGING_CONVENTIONS.md](LOGGING_CONVENTIONS.md)
- [ADR-0007](../../../docs/adr/0007-declarative-datasets.md)
