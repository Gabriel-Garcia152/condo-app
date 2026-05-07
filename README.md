# Sistema de Gestão de Condomínios

## Sobre o projeto

Plataforma para centralizar solicitações de manutenção em condomínios, conectando moradores, síndicos e prestadores de serviço.

---

## Estrutura do projeto

Este repositório segue o padrão **monorepo**, contendo múltiplas aplicações:

```id="y7h8mn"
apps/
  api/        # Backend (NestJS + Prisma)
  mobile/     # Aplicativo (em desenvolvimento)
```

---

## Aplicações

### API

Backend responsável por:

* autenticação
* gestão de solicitações
* orçamentos
* regras de negócio

 Veja mais em: `apps/api/README.md`

---

## Problema que resolve

* Falta de centralização de solicitações
* Comunicação fragmentada
* Falta de rastreabilidade

---

## Tecnologias principais

* Node.js
* NestJS
* Prisma
* PostgreSQL
* Docker

---

## Como rodar o projeto (API)

```bash id="2a3s4d"
docker compose up -d
cd apps/api
npx prisma migrate dev
npm run start:dev
```

---

## Roadmap

* [ ] Aplicativo mobile
* [ ] Notificações em tempo real
* [ ] Sistema de permissões avançado
* [ ] Integrações externas (nota fiscal, pagamentos)

---
