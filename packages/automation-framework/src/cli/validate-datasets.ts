import { resolve } from 'path';
import { DataProvider } from '../data/data-provider';

const dataDir = resolve(__dirname, '../data');
const provider = new DataProvider(dataDir);
const pairs = [
  {
    schema: 'schemas/auth-login.schema.json',
    dataset: 'datasets/auth-login-cases.json',
  },
  {
    schema: 'schemas/request-validation.schema.json',
    dataset: 'datasets/request-validation.csv',
  },
];

const errors: string[] = [];
for (const pair of pairs) {
  const schema = provider.loadSchema(pair.schema);
  const cases = provider.load(pair.dataset);
  errors.push(
    ...provider
      .validate(cases, schema)
      .map((error) => `${pair.dataset}: ${error}`),
  );
  console.log(`${pair.dataset}: ${cases.length} caso(s)`);
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(error);
  }
  process.exitCode = 1;
} else {
  console.log('Datasets válidos');
}
