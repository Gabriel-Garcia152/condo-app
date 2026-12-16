# Prompt usado com IA (Claude Code): testes E2E do front

Prompt inicial, copiado sem alterações. As mensagens seguintes foram a
aprovação do plano (Etapa 2) e as decisões de usar o GitHub Actions existente e
criar a branch a partir de `feature/automation-framework`. O uso da IA está
descrito em [`../../testes-e2e.md`](../../testes-e2e.md#12-uso-de-ia).

---

```markdown
# Tarefa: testes E2E de front com Playwright (condo-app)

## Contexto

Trabalho em grupo da disciplina **Engenharia de Qualidade de Software 3** (Jala University). Vale a nota final do módulo.

A **minha parte é somente o Playwright**: o item "E2E Tests: testes E2E (front) implementados, documentados e com evidências". Atue como um QA/SDET sênior.

Checklist do grupo, para contexto:

- [x] Arquitetura C4/UML (Contexto, Container, Classes), Singleton do RequestManager, quatro camadas e ADRs
- [x] Cobertura atingida e documentada
- [x] Testes de API/integração (Postman e Newman ou equivalente)
- [x] Stack declarada
- [x] Uso de IA documentado, com prompts e evidências
- [x] Tratamento de erros e exceções (framework e respostas da API)
- [x] Pipeline CI/CD no GitLab com estágios definidos, documentado e evidenciado
- [x] Contract tests das rotas
- [ ] Load tests (não é minha parte: não implemente)
- [x] Análise estática
- [x] Smoke tests
- [ ] **E2E de front (MINHA PARTE)**
- [x] Testes de regressão

Os itens marcados foram informados pelo grupo. Não refaça nenhum. Se encontrar algo que contradiga o checklist, apenas me avise.

## Regras

1. **Escopo:** só Playwright, sua documentação, evidências e a integração no pipeline.
2. **Não altere o comportamento da aplicação** nem os testes dos colegas. Se precisar de `data-testid` ou de outro ajuste no código-fonte, explique e peça aprovação antes.
3. **Não invente.** Rotas, telas, regras, usuários e comandos devem vir do código e da documentação do repo. Na dúvida, pergunte.
4. **Teste que encontra bug deve continuar falhando ou ser marcado com `test.fail` e justificativa.** Nunca enfraqueça uma asserção só para passar. Registre o bug e me avise.
5. **Git:** crie a branch `test/e2e-playwright` a partir da branch principal atualizada. Faça commits atômicos, seguindo o padrão de mensagens já usado no repo. **Não faça push, merge nem abra PR/MR**: eu faço isso manualmente.
6. **Segredos:** nada de senha ou token no código. Use variáveis de ambiente e atualize o `.env.example`. Nunca commite `.env` nem estado de autenticação.
7. Precisa funcionar no **Windows e no Linux**.
8. Sem engenharia excessiva: preciso conseguir explicar cada parte na avaliação.

## Etapa 1: análise (sem alterar arquivos)

- Leia README, docs, ADRs, diagramas, `package.json`/manifestos, Docker Compose, `.env.example`, `.gitlab-ci.yml` (e `.github/workflows`, se existir).
- Identifique stack, como subir front, back e banco, seed de dados, autenticação, perfis de usuário, telas, rotas e testes existentes (inclusive qualquer Playwright já presente).
- Rode a aplicação e a suíte existente. Registre o que falhar antes de qualquer mudança.
- Procure o enunciado ou os requisitos no repo. Se não houver, me peça.

## Etapa 2: plano (pare e espere minha aprovação)

Apresente:

- Matriz **requisito → fluxo → caso de teste → prioridade**.
- Para cada fluxo crítico: caminho feliz, validação/erro e permissão, quando fizer sentido.
- Candidatos usuais, **somente se existirem no app**: login/logout, sessão expirada, rota protegida, acesso por perfil, CRUDs principais, validação de formulários, mensagens de erro vindas da API, persistência após recarregar a página, fluxo das requisições (RequestManager) visto pela interface.
- Estratégia de dados de teste, isolamento e limpeza.
- Estratégia para o pipeline.
- Bloqueios, riscos e dúvidas.

## Etapa 3: implementação (incremental)

Primeiro um fluxo completo funcionando e rodando; depois os demais.

- `@playwright/test` na linguagem já usada pelo front (prefira TypeScript se o projeto usar).
- Organização sugerida, adaptando ao padrão do repo: `e2e/tests`, `e2e/pages` (Page Objects enxutos), `e2e/fixtures`, `playwright.config`.
- `baseURL` por variável de ambiente e `webServer` (ou Docker Compose) para subir a aplicação.
- Seletores por papel e texto acessível (`getByRole`, `getByLabel`); `getByTestId` quando necessário. Sem XPath ou CSS frágil.
- Asserções web-first (`await expect(...)`). **Proibido `waitForTimeout`.**
- Testes independentes, executáveis em qualquer ordem, criando e limpando os próprios dados.
- Autenticação reaproveitada com `storageState` (projeto de setup), com testes específicos para o login.
- Chromium como padrão; Firefox e WebKit só se o custo de execução for aceitável.
- Mock de rede apenas para cenários difíceis de reproduzir (ex.: erro 500). Os fluxos principais usam o back-end real.
- Tags (`@smoke`, `@regression`) se combinarem com a organização do grupo.
- Scripts: `test:e2e`, `test:e2e:ui`, `test:e2e:report` (ou equivalentes).

## Etapa 4: pipeline

- Adicione o job `e2e` ao `.gitlab-ci.yml`, respeitando os estágios existentes.
- Use a imagem oficial `mcr.microsoft.com/playwright` na **mesma versão** do pacote.
- Suba a aplicação e suas dependências no job, com health check.
- `retries` apenas no CI; `trace` e vídeo retidos em falha; screenshot em falha.
- Publique como artefatos o relatório HTML e o resultado JUnit, inclusive quando o job falhar (`artifacts: when: always`).
- Use `rules: changes` só se for coerente com o restante do pipeline, e documente.
- Se o repo não usar GitLab CI, me avise antes de criar qualquer pipeline.

## Etapa 5: documentação e evidências

Crie `docs/testes-e2e.md` (ou siga a estrutura de docs/Wiki existente), em português natural e objetivo, com:

- objetivo, escopo e o que ficou fora
- arquitetura dos testes (com um diagrama Mermaid simples)
- pré-requisitos, instalação e execução local (Windows e Linux) e no CI
- variáveis de ambiente
- matriz de rastreabilidade requisito → teste
- resultados reais: total, aprovados, falhos, ignorados e tempo
- bugs encontrados, com passos para reproduzir
- limitações
- como depurar (UI mode, trace viewer)
- seção de uso de IA: prompts usados (inclua este), o que foi gerado e o que eu revisei ou corrigi

Evidências em `docs/evidencias/e2e/`: screenshots dos fluxos principais e resumo da execução. Não commite relatórios pesados, vídeos nem traces; eles ficam como artefatos do CI. A evidência do pipeline eu capturo depois do push: deixe um espaço marcado para ela. **Nunca fabrique resultado ou captura.**

Adicione no README uma seção curta apontando para esse documento.

## Critérios de pronto

- [ ] Todos os fluxos aprovados no plano estão cobertos
- [ ] A suíte passa a partir de um ambiente limpo (ou as falhas são bugs reais documentados)
- [ ] `--repeat-each=3` sem testes instáveis
- [ ] Sem `test.only`, `waitForTimeout` ou segredos no código
- [ ] Lint e checagem de tipos passando
- [ ] Testes existentes continuam como antes
- [ ] Job `e2e` configurado, com a sintaxe do CI validada
- [ ] Documentação e evidências conferem com a execução real
- [ ] `git status` limpo e commits atômicos

## Entrega final

Mostre: resumo do que foi feito, saída real da última execução, lista de commits, pendências que dependem de mim (push, MR, captura do pipeline) e um **roteiro curto para eu explicar os testes na apresentação**, com prováveis perguntas do professor e respostas.

Comece pela Etapa 1.
```
