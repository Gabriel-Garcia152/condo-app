# Sistema de Gestão de Condomínios

## Sobre o projeto

Plataforma para centralizar solicitações de manutenção em condomínios, conectando moradores, síndicos e prestadores de serviço.

---

## Estrutura do projeto

Este repositório segue o padrão **monorepo** com npm workspaces:

```id="y7h8mn"
apps/
  api/        # Backend (NestJS + Prisma)
packages/
  shared-types/  # Contratos compartilhados (enums, interfaces, inputs)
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
# 1. Instalar dependências (a partir da raiz, workspaces resolvem tudo)
npm install

# 2. Build dos pacotes compartilhados
npm run -w packages/shared-types build

# 3. Subir banco de dados
docker compose up -d

# 4. Rodar migrations
cd apps/api
npx prisma migrate dev

# 5. Iniciar servidor
npm run start:dev
```

---

## Roadmap

* [ ] Aplicativo mobile
* [ ] Notificações em tempo real
* [ ] Sistema de permissões avançado
* [ ] Integrações externas (nota fiscal, pagamentos)

---
