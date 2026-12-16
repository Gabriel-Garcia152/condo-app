# Plano — Termos de Uso e Política de Privacidade

Status: planejado (não iniciado)

## Contexto

O app coleta dados pessoais (nome, e-mail, senha — hash no Supabase/GoTrue —, CNPJ e
endereço do condomínio, fotos de manutenção, texto livre em descrições/comentários/
avaliações, e metadados de aprovação `approvedById/At`) e hoje **não possui nenhum
documento legal, banner de cookies nem tecnologia de consentimento**. Ausência é o
maior risco: sem base legal mapeada por finalidade, sem direitos do titular
(exclusão/portabilidade), sem política de retenção e sem registro de operadores.

Lacunas mapeadas (LGPD):

- **Sem Termos de Uso nem Política de Privacidade**; nenhuma menção a
  terms/privacy/LGPD/consent no código ou docs.
- **Sem consentimento no registro** (`register-form.tsx` não tem checkbox).
- **Sem banner/aviso de cookies** (sessão httpOnly do backend + preferência de tema
  do next-themes em localStorage).
- **Sem direitos do titular self-service**: `DELETE /users/:id` é só ADMIN
  (`users.controller.ts:175`); e-mail não é editável pelo usuário
  (`update-me.dto.ts:4`); sem exportação/portabilidade.
- **Sem política de retenção** de dados pessoais (o `stale-request-cleanup` só
  cancela requests abertas >30 dias).
- Operadores **não documentados**: Supabase (Auth + Postgres + e-mail transacional) e
  MinIO/S3.
- Exposição de e-mail a outros perfis: lista de membros (`condominium.service.ts:114`),
  prospects (`users.service.ts:156`), `requesterName` em cards/detalhe.
- CPF previsto em `docs/reference/REQUISITOS.md` mas não implementado (cuidado antes
  de adicionar dado sensível sem justificativa).
- **Contato de prestadores (decisão WORKER_FLOW §9):** nome, **telefone**, área de atuação
  e avaliação média do prestador ficarão **visíveis a síndicos e a moradores com solicitação
  aprovada**. É exposição a um público definido — precisa constar na política (finalidade:
  contratação do serviço; base legal: execução do contrato/legítimo interesse) e no fluxo de
  cadastro de prestador (transparência no momento da coleta). Ver `docs/plans/WORKER_FLOW.md`.

  Ponto de atenção LGPD: `phone` entra como dado pessoal obrigatório para `WORKER`; a
  política deve declarar não haver transferência a terceiros fora dos operadores, e que a
  visibilidade se restringe ao síndico e ao morador com solicitação aprovada.

Pontos que já mitigam (devem ser citados na política como garantias): cookies
httpOnly + secure + sameSite (`auth.controller.ts:131-162`), refresh com rotação, rate
limiting (3 req/s), erros genéricos anti-enumeração, upload validado por magic bytes,
`/uploads` protegido por JWT, isolamento por `condominiumId` entre condomínios.

## Escopo

Páginas públicas estáticas `/termos` e `/privacidade` (dark premium, coerentes com a
landing), links legais no rodapé, consentimento no registro e aviso de cookies
declarado na política.

## 1. Arquivos novos

- `apps/web/src/app/termos/page.tsx` — server component, `export const metadata`
  (title/description/OG). Estrutura: header com logo linkável, `h1`, "Última
  atualização", sumário com âncoras e conteúdo em `max-w-3xl`.
- `apps/web/src/app/privacidade/page.tsx` — idem.
- `apps/web/components/legal/legal-page-shell.tsx` — wrapper reutilizável (fundo
  zinc-950 + grid sutil, artigo tipográfico, sumário). **Só server-safe** (sem
  Sheet/client; ícones, se usados, via `@phosphor-icons/react/dist/ssr/*` — o build
  CSR quebra na pré-renderização RSC com `createContext is not a function`).

## 2. Edições em arquivos existentes

- `apps/web/components/landing/landing-footer.tsx` — adicionar coluna "Legal" com
  links para `/termos` e `/privacidade` (grid 3 colunas → possível 4).
- `apps/web/components/auth/register-form.tsx` — novo estado `acceptedTerms`;
  checkbox de consentimento ("Li e aceito os Termos de Uso e a Política de
  Privacidade", links abrindo em nova aba); submit desabilitado/validado até marcar.
- Sem alterações em middleware/API neste escopo, salvo decisão da seção 6.

## 3. Conteúdo dos Termos de Uso (rascunho a redigir — revisável, não substitui parecer jurídico)

- Aceitação e vínculo.
- Descrição do serviço (gestão de solicitações de manutenção em condomínios).
- Capacidade civil (18+).
- Responsabilidade do cadastro e da conta.
- Conduta e conteúdo de terceiros (fotos + texto livre; proibição de dados sensíveis).
- Contas de síndico/admin/prestador e responsabilidade do cadastrante.
- Suspensão e revogação de acesso (recurso existente).
- Licença de uso sobre conteúdo enviado.
- Indisponibilidade/limitação de responsabilidade.
- Alterações dos termos.
- Foro.

## 4. Conteúdo da Política de Privacidade (LGPD)

- Dados coletados: nome, e-mail, senha (hash em operador), CNPJ + endereço do
  condomínio, fotos, texto livre, metadados de aprovação.
- Dados de prestadores: nome, e-mail, **telefone**, área de atuação e avaliação média —
  coletados para o fluxo de cotação/execução; **visíveis a síndico e morador com solicitação
  aprovada** (§9 do WORKER_FLOW). Base legal: execução do contrato / legítimo interesse
  (necessidade de contato para prestar o serviço); transparência no cadastro do prestador.
- Finalidades e bases legais por operação.
- Exposição interna: e-mail visível a síndico/admin; `requesterName` em solicitações.
- Operadores/processadores: Supabase (Auth + Postgres + e-mail transacional), MinIO/S3.
- Cookies: sessão httpOnly (necessária) + preferência de tema em localStorage
  (dispensável, não é cookie).
- Medidas de segurança: TLS, hash em GoTrue, rate limiting, isolamento por condomínio.
- Retenção e eliminação (política a definir).
- Direitos do titular: acesso; correção limitada (e-mail não editável hoje);
  exclusão via ADMIN (sem self-service); portabilidade **não disponível** — declarar
  limitação + roadmap.
- Menores (18+).
- Alterações da política.
- Encarregado/contato (e-mail a definir).

## 5. Verificação

- `npm run typecheck` (web), `npm run lint` (web), `npm run test` (web — 15 suítes / 141 testes em 2026-12-07),
  `npm run build` (web), smoke `curl` em `/termos` e `/privacidade` na :3001.

## 6. Decisões pendentes (perguntar antes de implementar)

1. **Consentimento no backend?** Recomendado em passo separado: registrar
   `acceptedTermsAt`/`acceptedPolicyAt` na `User` (migration + payload de registro).
   Alternativa: apenas checkbox no frontend neste escopo.
2. **Contato/encarregado**: usar placeholder `contato@condogarcia.com` ou e-mail real.
3. **Links legais**: só no footer da landing ou também mini-rodapé no `register`/`login`.
4. **Transparência no cadastro de prestador** (WORKER_FLOW §9): confirmar se o aviso de
   visibilidade do telefone entra no formulário de cadastro (checkbox/nota) já nesta entrega
   ou apenas na política — recomendado nota no formulário quando o campo `phone` for criado.

## Ordem de execução sugerida

1. `legal-page-shell` + páginas `/termos` e `/privacidade` com conteúdo.
2. Link coluna "Legal" no footer da landing.
3. Checkbox de consentimento no `register-form`.
4. Verificação (typecheck/lint/test/build/smoke).
5. (Opcional, se aprovado) consentimento no backend — migration + API + payload.