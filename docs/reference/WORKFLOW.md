# Workflow — Fluxo de Solicitações

> Fluxogramas do ciclo de vida de uma solicitação de manutenção no Condo Garcia.

---

## Fluxo Principal

```mermaid
flowchart TD
    Start((Início)) --> A[Morador cria solicitação]
    A --> B[Solicitação registrada com status OPEN]
    B --> C{Síndico analisa}

    C -- Aprova --> D[Solicitação vai para PENDING]
    C -- Cancela --> Cancelada[Solicitação CANCELED]

    D --> E{Prestador da área envia orçamento?}

    E -- Primeiro orçamento --> F[Status: BUDGETING]
    F --> G{Síndico aprova um orçamento?}
    G -- Aprova --> H[Status: APPROVED<br/>demais propostas REJECTED<br/>assignedWorkerId definido]
    G -- Cancela --> Cancelada

    H --> J[Prestador atribuído inicia serviço]
    J --> K[Status: IN_PROGRESS]
    K --> L[Prestador conclui serviço]
    L --> M[Status: VALIDATING]

    M --> N{Síndico valida?}

    N -- Aprova --> O[Status: COMPLETED]
    N -- Solicita ajuste --> P[Status: ADJUSTING]
    N -- Cancela --> Cancelada

    P -- Mesmo prestador reexecuta --> J
    P -- Reabre cotação --> F

    O --> R[Avaliação do morador/síndico<br/>1 por solicitação]
    R --> End((Fim))
    Cancelada --> End
```

---

## Fluxo Detalhado com Papéis

```mermaid
flowchart TD
    Start((Início))

    %% Fase 1: Abertura
    subgraph Fase1["Fase 1 — Abertura"]
        Start --> A[Morador preenche formulário]
        A --> A1[Adiciona imagens de evidência]
        A1 --> A2[Define título, descrição e área]
        A2 --> A3[Solicitação criada — status OPEN]
    end

    %% Fase 2: Análise
    subgraph Fase2["Fase 2 — Análise do Síndico"]
        A3 --> B{Síndico decide}
        B -- Aprova --> B1[Libera para cotação — PENDING]
        B -- Cancela --> B2[CANCELED]
    end

    %% Fase 3: Orçamento
    subgraph Fase3["Fase 3 — Orçamento (worker)"]
        B1 --> C[Prestadores da área vêem a fila]
        C --> C1[Primeiro orçamento<br/>PENDING → BUDGETING]
        C1 --> C2{Síndico decide o orçamento}
        C2 -- Aprova um --> C3[APPROVED<br/>demais propostas REJECTED<br/>assignedWorkerId definido]
        C2 -- Rejeita --> C5[Orçamento REJECTED<br/>solicitação segue BUDGETING]
        C5 --> C2
    end

    %% Fase 4: Execução
    subgraph Fase4["Fase 4 — Execução"]
        C3 --> D[Prestador atribuído inicia — IN_PROGRESS]
        D --> D1[Prestador executa manutenção]
        D1 --> D2[Marca como concluído — VALIDATING]
    end

    %% Fase 5: Validação
    subgraph Fase5["Fase 5 — Validação"]
        D2 --> E{Síndico valida?}
        E -- Aprova --> E1[COMPLETED]
        E -- Solicita ajuste --> E2[ADJUSTING]
        E2 -- Reabre cotação --> E3[Retorna para BUDGETING<br/>zera propostas + assignedWorkerId]
        E2 -- Worker reexecuta --> D
        E3 --> C
    end

    %% Fase 6: Avaliação
    subgraph Fase6["Fase 6 — Avaliação"]
        E1 --> F1[Morador/Síndico avalia<br/>1 vez por solicitação]
        F1 --> F2[Média recalculada<br/>no vínculo do worker]
    end

    %% Estados finais
    B2 --> End((Fim))
    F2 --> End

    %% Estilo
    style Fase1 fill:#1a1a2e,stroke:#4ade80
    style Fase2 fill:#1a1a2e,stroke:#facc15
    style Fase3 fill:#1a1a2e,stroke:#60a5fa
    style Fase4 fill:#1a1a2e,stroke:#f97316
    style Fase5 fill:#1a1a2e,stroke:#a78bfa
    style Fase6 fill:#1a1a2e,stroke:#f472b6
```

---

## Fluxo de Upload de Imagens

```mermaid
flowchart TD
    A[Usuário seleciona imagem] --> B{Validação client-side}
    B -- Tamanho OK --> C[FormData com arquivo]
    B -- Excede 5MB --> D[Erro: arquivo muito grande]

    C --> E[POST /attachments]
    E --> F{Upload para MinIO/S3}
    F -- Sucesso --> G[Attachment criado no banco]
    F -- Falha --> H[Erro: upload falhou]

    G --> I[Imagem renderizada no card]

    I --> J{Usuário exclui?}
    J -- Sim --> K[DELETE /attachments/:id]
    K --> L[Arquivo removido do MinIO]
    L --> M[Card removido da UI]

    style D fill:#7f1d1d
    style H fill:#7f1d1d
    style I fill:#14532d
```

---

## Fluxo de Avatar

```mermaid
flowchart TD
    A[Usuário clica no avatar] --> B[Seleciona imagem]
    B --> C{Validação client-side}
    C -- Tamanho OK --> D[FormData com arquivo]
    C -- Excede 2MB --> E[Erro: arquivo muito grande]

    D --> F["PATCH /users/me/avatar"]
    F --> G{Validação server-side}
    G -- MIME + magic bytes + tamanho --> H[Upload para MinIO/S3<br/>(pasta avatars/)]
    G -- Falha --> L[Erro: upload falhou]

    H --> I[Avatar antigo deletado<br/>chave via getPublicUrl]
    I --> J[Novo avatarUrl salvo em User]
    J --> K[AuthContext.updateUser<br/>re-renderiza avatar]

    style E fill:#7f1d1d
    style L fill:#7f1d1d
    style K fill:#14532d
```

> O avatar **não** é salvo no `localStorage` — o `AuthContext` é a única fonte no cliente, populado a partir de `GET /users/me`.

---

## Fluxo de Autenticação

```mermaid
flowchart TD
    A[Usuário acessa /login] --> B[Preenche email + senha]
    B --> C["POST /api/auth/login<br/>(mesma origem, com cookies)"]
    C --> D{Backend valida<br/>no GoTrue?}

    D -- Sim --> E[API define cookies httpOnly<br/>auth-token 1h + auth-refresh-token 30d]
    D -- Não --> F[Erro 401<br/>ex.: 'E-mail ainda não confirmado' ou 'Credenciais inválidas']

    E --> G["GET /api/users/me<br/>(o cookie autentica)"]
    G --> H[AuthContext recebe user<br/>— nada é salvo em localStorage]
    H --> I[Redireciona para /dashboard]

    I --> J{Rotas /dashboard?<br/>middleware.ts}
    J -- Sem cookie --> N[Redireciona para /login?redirect=...]
    J -- Com cookie --> M[Acessa rota protegida]
    M --> K{Checagem de papel<br/>no servidor (RolesGuard)}

    F --> A
    N --> A

    style F fill:#7f1d1d
    style M fill:#14532d
    style K fill:#14532d
```

> **Nenhum token é exposto ao JavaScript.** O browser envia os cookies automaticamente (`withCredentials: true`); o frontend fala apenas com a própria origem via rewrite `/api/* → ${API_URL}/*`.
> Quando o access token expira, o interceptor do Axios chama `POST /auth/refresh` uma única vez (promise lock) e faz replay da requisição original.

---

## Fluxo de Confirmação de E-mail

```mermaid
flowchart TD
    A[Usuário envia /register] --> B["POST /auth/register"]
    B --> C[GoTrue cria em auth.users<br/>e envia e-mail de confirmação]
    C --> D[Trigger on_auth_user_created<br/>cria public.User + Membership PENDING]
    D --> E["UI mostra 'verifique seu e-mail'<br/>(sessão NÃO é aberta)"]
    E --> F["Usuário clica no link<br/>(Inbucket em dev :54324)"]
    F --> G["/auth/callback?token=..&email=..&type=email"]
    G --> H["POST /auth/verify-email<br/>→ verifyOtp"]
    H --> I[Cookies definidos]
    I --> J[Trigger on_auth_user_updated<br/>reflete emailVerified]

    style E fill:#7f1d1d
    style J fill:#14532d
```

---

## Fluxo de Recuperação de Senha

```mermaid
flowchart TD
    A["/login → 'Esqueceu a senha?'"] --> B["/forgot-password"]
    B --> C["POST /auth/forgot-password"]
    C --> D[GoTrue envia e-mail<br/>com link /reset-password?token=..&type=recovery]
    D --> E[Usuário abre o link]
    E --> F["/reset-password?token=..&email=.."]
    F --> G["POST /auth/reset-password"]
    G --> H[verifyOtp type=recovery]
    H --> I["auth.admin.updateUserById({ password })"]
    I --> J[Redireciona para /login]

    style J fill:#14532d
```

---

## Fluxo de Exclusão de Solicitação

```mermaid
flowchart TD
    A[Usuário clica Excluir] --> B{Diálogo de confirmação}
    B -- Cancela --> C[Fecha diálogo]
    B -- Confirma --> D["DELETE /request/:id<br/>(singular)"]
    D --> E{Permitido?<br/>PLATFORM_ADMIN ou SYNDIC do condomínio}

    E -- Não --> K[403 Forbidden]
    E -- Sim --> F["$transaction:<br/>StatusHistory → Budget →<br/>Attachment → Rating → Request"]
    F --> G[Card removido da lista]
    G --> J[Redireciona para /dashboard/requests]

    style K fill:#7f1d1d
    style G fill:#14532d
```

> Os objetos do storage não são apagados nessa transação — apenas os registros. Ver [`DESIGN_PATTERNS.md`](DESIGN_PATTERNS.md#13-cascade-delete-pattern-transaction).

---

## Fluxo de Aprovação de Acesso

```mermaid
flowchart TD
    A[RESIDENT sem condomínio ativo] --> B["POST /condominium/:id/join"]
    B --> C[CondominiumMembership criada<br/>status PENDING]
    C --> D[Membro aparece em<br/>GET /users/prospects]
    D --> E["Síndico/Admin em /dashboard/moradores"]
    E --> F{"PATCH /users/:id/access"}
    F -- APPROVED --> G[Status APPROVED<br/>+ approvedById/approvedAt]
    G --> H[User.condominiumId definido<br/>como condomínio ativo]
    F -- REJECTED --> I[Status REJECTED]
    I --> J[Membro pode autenticar<br/>mas recebe 403 nos recursos]

    H --> K[Acesso liberado]
    style K fill:#14532d
    style J fill:#7f1d1d
```
