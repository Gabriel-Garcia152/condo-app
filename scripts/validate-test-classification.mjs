import { readFileSync, readdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const testDir = resolve(repoRoot, 'apps/api/test');
const profilePattern = /\.(smoke|regression|extended)\.e2e-spec\.ts$/;

const files = readdirSync(testDir).filter((file) =>
  file.endsWith('.e2e-spec.ts'),
);
const errors = [];

for (const file of files) {
  const match = profilePattern.exec(file);
  if (!match) {
    errors.push(`${file}: use .smoke., .regression. ou .extended. no nome`);
    continue;
  }

  const source = readFileSync(resolve(testDir, file), 'utf8');
  if (!source.includes('setupE2eSuite(')) {
    errors.push(`${file}: não chama setupE2eSuite()`);
  }
  if (!source.includes('tier:')) {
    errors.push(`${file}: não declara o tier (${match[1]})`);
  }
  if (!source.includes('speed:')) {
    errors.push(`${file}: declara o speed`);
  }
}

if (errors.length > 0) {
  console.error('Classificação de testes inválida:');
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log(`Classificação válida: ${files.length} suítes e2e.`);
