# Requisitos do Sistema — Condo Garcia

> Organizado a partir de entrevista com stakeholders (2026-04-25).
> **Status de implementação** conferido em 2026-09-27. Requisitos marcados `[x]` existem no código; o detalhamento técnico está em [`ARCHITECTURE.md`](ARCHITECTURE.md) e [`WORKFLOW.md`](WORKFLOW.md).

---

## Contexto

- **Problema:** Falta de um ponto comum para centralizar solicitações de manutenção em condomínios.
- **Demanda:** Alta demanda por parte dos moradores e falta de centralização para comunicação entre moradores, síndicos e prestadores de serviço.

---

## Entidades do Sistema

### Condomínio
| Campo | Descrição |
|-------|-----------|
| Nome | Nome do condomínio |
| CNPJ | Cadastro Nacional da Pessoa Jurídica |
| Endereço | Localização física |

### Empresa Prestadora de Serviço
| Campo | Descrição |
|-------|-----------|
| CNPJ | Cadastro Nacional da Pessoa Jurídica |
| Nome | Razão social |
| Área de atuação | Hidráulica, Elétrica, Construção Civil |
| E-mail | Contato principal |

### Prestador de Serviço
| Campo | Descrição |
|-------|-----------|
| Cargo | Dono ou Colaborador |
| Nome | Nome completo |
| Foto | Avatar/perfil |
| Empresa vinculada | Empresa prestadora associada |
| Avaliações | Notas dadas por outros síndicos |

### Síndico Profissional
| Campo | Descrição |
|-------|-----------|
| Nome | Nome completo |
| Empresa | Empresa vinculada |
| CNPJ | Cadastro Nacional da Pessoa Jurídica |
| E-mail | Contato principal |
| Senha | Autenticação |

### Síndico (Morador)
| Campo | Descrição |
|-------|-----------|
| Nome | Nome completo |
| CPF | Cadastro de Pessoa Física |
| E-mail | Contato principal |
| Senha | Autenticação |

### Morador
| Campo | Descrição |
|-------|-----------|
| Nome | Nome completo |
| E-mail | Contato principal |
| Senha | Autenticação |

### Solicitação
| Campo | Descrição |
|-------|-----------|
| Imagem / Vídeo | Evidência do problema |
| Título | Resumo do problema |
| Descrição | Detalhamento |
| Área | Hidráulica, Elétrica, Construção Civil |

### Avaliação
| Campo | Descrição |
|-------|-----------|
| Estrelas | Quantidade de estrelas (1–5) |
| Descrição | Comentário |
| Data de criação | Data da avaliação |

---

## Áreas de Serviço

- Hidráulica
- Elétrica
- Construção Civil em geral

---

## Funcionalidades por Papel

### Morador
- [x] Realizar cadastro no aplicativo (com confirmação de e-mail)
- [x] Entrar em um condomínio e aguardar aprovação de acesso
- [x] Registrar uma nova solicitação
- [x] Acompanhar solicitações abertas (OS — Ordem de Serviço) do próprio condomínio
- [ ] Acessar histórico geral (de todos os moradores)
- [ ] Filtrar solicitações no histórico

### Síndico
- [x] Cadastrar novos condomínios
- [x] Aprovar/revogar acesso de moradores ao condomínio (`GET /users/prospects`, `PATCH /users/:id/access`)
- [x] Consultar estatísticas do condomínio (`GET /condominium/:id/stats`)
- [x] Filtrar solicitações por condomínio e por área de atuação
- [x] Permitir ou bloquear acesso de prestadores/empresas a determinados condomínios (`CondominiumRestriction`)
- [ ] Exportar relatório de solicitações em Excel

> Nota: "Liberar acesso de moradores" estava marcado como pendente na versão original desta lista, mas foi implementado — ver [`../plans/MULTI_CONDOMINIUM_PLAN.md`](../plans/MULTI_CONDOMINIUM_PLAN.md) para o que falta para o cenário multi-condomínio.

### Prestador (Profissional)
- [x] Empresa prestadora cadastrada por admin e vínculo empresa↔prestador (`CompanyMembership`)
- [x] Lançar orçamentos (`Budget` + `BudgetStatus`, endpoints e UI)
- [ ] Aceitar (ou não) solicitações, postando comentários e observações
- [x] Avaliação pós-conclusão pelo morador/síndico (`Rating`)
- [ ] Emitir nota fiscal

### Admin
- [x] Área administrativa com painel consolidado (`/dashboard/admin`)
- [x] Visualizar usuários de todos os condomínios
- [x] Gestão de permissões por condomínio (papel por vínculo em `CondominiumMembership`)

### Funcionalidades Gerais
- [ ] Exportar solicitações como arquivo PDF isolado
- [ ] Criar um bloco de notas para acesso dos síndicos

---

## Telas

| Tela | Descrição | Status |
|------|-----------|--------|
| Landing | Página pública de apresentação do produto | [x] |
| Login / Cadastro | Autenticação com confirmação de e-mail | [x] |
| Recuperação / Redefinição de senha | Fluxo de e-mail com token | [x] |
| Inicial | Solicitações recentes e filtro por status/área | [x] |
| Criação de solicitações | Formulário de abertura com upload | [x] |
| Detalhe da solicitação | Histórico, anexos, transições de status | [x] |
| Moradores | Gestão de acesso (síndico/admin) | [x] |
| Estatísticas | Painel do condomínio (síndico) | [x] |
| Administração | Área do admin | [x] |
| Perfil | Nome e avatar | [x] |
| Listagem de empresas | Empresas disponíveis para contratação | [ ] |

---

## Regras de Negócio

1. Solicitações não aprovadas são **canceladas automaticamente** após 30 dias em status `OPEN` (configurável via `STALE_REQUEST_DAYS`; job diário às 3h). A regra original da entrevista previa **7 dias e exclusão** — ajustada para 30 dias e cancelamento para preservar o histórico.
2. Solicitações de valores altos precisam passar por assembléia. *(Não implementada — existe fluxo de orçamento com aprovação do síndico, mas não há assembleia nem limite de valor.)*
3. Só é possível abrir solicitação com vínculo de membro **aprovado** no condomínio.
4. Prestadores não enxergam solicitações ainda em `OPEN` (listagem, detalhe e anexos).

---

## Plataformas

- **Inicialmente:** Aplicativo mobile (computador, Android e iOS)
- **Implementado:** Web responsivo (mobile-first) via Next.js
- **Planejado:** PWA instalável com leitura offline — [`../plans/PWA_IMPLEMENTATION_PLAN.md`](../plans/PWA_IMPLEMENTATION_PLAN.md)
