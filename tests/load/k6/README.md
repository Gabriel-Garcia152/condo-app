# Cenários de carga (k6)

Os cenários desta pasta exercitam a API com smoke, load, stress e soak. Para
pré-requisitos, configuração da stack, comandos, variáveis e regras de
segurança, use o [guia de testes](../../../docs/TESTING.md) e o
[runbook de carga](../../../docs/operations/LOAD_TESTING.md).

Arquivos de cenário ficam em `scenarios/`; funções comuns de autenticação,
requisições, configuração e summary ficam em `lib/`. Para checar os tipos sem
executar carga:

```bash
npm run test:load:typecheck
```
