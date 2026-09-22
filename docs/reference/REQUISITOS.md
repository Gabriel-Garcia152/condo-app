# Requisitos do Sistema — Condo Garcia

> Organizado a partir de entrevista com stakeholders (2026-04-25).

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
- [x] Realizar cadastro no aplicativo
- [x] Registrar uma nova solicitação
- [x] Acompanhar solicitações abertas (OS — Ordem de Serviço)
- [ ] Acessar histórico geral (de todos os moradores)
- [ ] Filtrar solicitações no histórico

### Síndico
- [x] Cadastrar novos condomínios
- [ ] Permitir ou bloquear acesso de empresas a determinados condomínios
- [ ] Liberar acesso de moradores
- [x] Filtrar solicitações por condomínio e por área de atuação
- [ ] Exportar relatório de solicitações em Excel

### Prestador (Profissional)
- [ ] Cadastrar empresa
- [ ] Lançar orçamentos
- [ ] Aceitar (ou não) solicitações, postando comentários e observações
- [ ] Emitir nota fiscal

### Funcionalidades Gerais
- [ ] Exportar solicitações como arquivo PDF isolado
- [ ] Criar um bloco de notas para acesso dos síndicos

---

## Telas

| Tela | Descrição |
|------|-----------|
| Inicial | Manutenções mais recentes e solicitações abertas com filtro por status |
| Listagem de empresas | Empresas disponíveis para contratação |
| Criação de solicitações | Formulário de abertura |
| Histórico | Histórico completo de solicitações |

---

## Regras de Negócio

1. Solicitações não aprovadas serão excluídas após 7 dias.
2. Solicitações de valores altos precisam passar por assembléia.

---

## Plataformas

- **Inicialmente:** Aplicativo mobile (computador, Android e iOS)
- **Implementado:** Web responsivo (mobile-first) via Next.js
