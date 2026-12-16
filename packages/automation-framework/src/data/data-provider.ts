import { readFileSync } from 'fs';
import { resolve } from 'path';
import { stringifyContextValue, type TestContext } from '../core/test-context';

export interface DatasetCase {
  id: string;
  description: string;
  endpoint: string;
  method: string;
  input: Record<string, unknown>;
  expected: {
    status: number;
    assertions: string[];
  };
}

export interface DatasetSchema {
  id: string;
  required: string[];
  allowedStatuses?: number[];
  inputFields?: string[];
}

export function createDefaultDataProvider(): DataProvider {
  return new DataProvider(__dirname);
}

export class DataProvider {
  constructor(private readonly baseDir: string = __dirname) {}

  load(file: string): DatasetCase[] {
    const path = resolve(this.baseDir, file);
    const content = readFileSync(path, 'utf8');
    return file.endsWith('.csv')
      ? this.parseCsv(content)
      : (JSON.parse(content) as DatasetCase[]);
  }

  loadSchema(file: string): DatasetSchema {
    return JSON.parse(
      readFileSync(resolve(this.baseDir, file), 'utf8'),
    ) as DatasetSchema;
  }

  validate(cases: DatasetCase[], schema: DatasetSchema): string[] {
    const errors: string[] = [];
    const ids = new Set<string>();

    for (const [index, testCase] of cases.entries()) {
      const label = testCase.id || `índice ${index}`;
      for (const field of schema.required) {
        if (testCase[field as keyof DatasetCase] === undefined) {
          errors.push(`${label}: campo obrigatório ausente "${field}"`);
        }
      }
      if (ids.has(testCase.id)) {
        errors.push(`${label}: id duplicado`);
      }
      ids.add(testCase.id);
      if (
        schema.allowedStatuses &&
        !schema.allowedStatuses.includes(testCase.expected?.status ?? -1)
      ) {
        errors.push(
          `${label}: status ${testCase.expected?.status ?? 'ausente'} não permitido`,
        );
      }
      if (schema.inputFields) {
        for (const field of schema.inputFields) {
          if (!(field in (testCase.input ?? {}))) {
            errors.push(`${label}: input sem o campo "${field}"`);
          }
        }
      }
    }

    return errors;
  }

  resolve(cases: DatasetCase[], context: TestContext): DatasetCase[] {
    return cases.map(
      (testCase) =>
        JSON.parse(
          JSON.stringify(testCase).replace(
            /\{\{\s*ctx\.([a-zA-Z0-9_]+)\s*\}\}/g,
            (_match, key: string) =>
              stringifyContextValue(context.get<unknown>(key)),
          ),
        ) as DatasetCase,
    );
  }

  private parseCsv(content: string): DatasetCase[] {
    const rows = this.parseRows(content);
    if (rows.length < 2) {
      return [];
    }

    const headers = rows[0];
    return rows.slice(1).map((row) => {
      const raw = Object.fromEntries(
        headers.map((header, index) => [header, row[index] ?? '']),
      );
      return {
        id: raw.id,
        description: raw.description,
        endpoint: raw.endpoint,
        method: raw.method,
        input: JSON.parse(raw.input_json) as Record<string, unknown>,
        expected: {
          status: Number(raw.expected_status),
          assertions: JSON.parse(raw.assertions_json) as string[],
        },
      };
    });
  }

  private parseRows(content: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;

    for (let index = 0; index < content.length; index += 1) {
      const char = content[index];
      if (char === '"') {
        if (quoted && content[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (char === ',' && !quoted) {
        row.push(field);
        field = '';
      } else if ((char === '\n' || char === '\r') && !quoted) {
        if (char === '\r' && content[index + 1] === '\n') {
          index += 1;
        }
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += char;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows.filter((entry) => entry.some((value) => value.trim() !== ''));
  }
}
