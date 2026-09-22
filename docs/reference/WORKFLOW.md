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
    C -- Resolve direto --> Concluida1[Solicitação COMPLETED]

    D --> E{Síndico encaminha?}

    E -- Orçamento --> F[Status: BUDGETING]
    E -- Resolve direto --> Concluida2[Solicitação COMPLETED]

    F --> G{Prestador avalia}
    G -- Aceita --> H[Status: APPROVED]
    G -- Reabre --> I[Status: OPEN]

    H --> J[Prestador inicia serviço]
    J --> K[Status: IN_PROGRESS]
    K --> L[Prestador conclui serviço]
    L --> M[Status: VALIDATING]

    M --> N{Síndico valida?}

    N -- Aprova --> O[Status: COMPLETED]
    N -- Solicita ajuste --> P[Status: ADJUSTING]

    P --> Q[Retorna para BUDGETING]

    Cancelada --> End((Fim))
    Concluida1 --> End
    Concluida2 --> End
    O --> End
    I --> E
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
        B -- Aprova --> B1[Encaminha para orçamento — PENDING]
        B -- Cancela --> B2[CANCELED]
        B -- Resolve direto --> B3[COMPLETED]
    end

    %% Fase 3: Orçamento
    subgraph Fase3["Fase 3 — Orçamento"]
        B1 --> C[Prestador avalia o problema]
        C --> C1[Lança orçamento — BUDGETING]
        C1 --> C2{Síndico aprova orçamento?}
        C2 -- Sim --> C3[APPROVED]
        C2 -- Não --> C4[Reabre — OPEN]
    end

    %% Fase 4: Execução
    subgraph Fase4["Fase 4 — Execução"]
        C3 --> D[Prestador inicia serviço — IN_PROGRESS]
        D --> D1[Prestador executa manutenção]
        D1 --> D2[Marca como concluído — VALIDATING]
    end

    %% Fase 5: Validação
    subgraph Fase5["Fase 5 — Validação"]
        D2 --> E{Síndico valida?}
        E -- Aprova --> E1[COMPLETED]
        E -- Solicita ajuste --> E2[ADJUSTING]
        E2 --> E3[Retorna para BUDGETING]
        E3 --> C1
    end

    %% Estados finais
    B2 --> End((Fim))
    B3 --> End
    C4 --> B
    E1 --> End

    %% Estilo
    style Fase1 fill:#1a1a2e,stroke:#4ade80
    style Fase2 fill:#1a1a2e,stroke:#facc15
    style Fase3 fill:#1a1a2e,stroke:#60a5fa
    style Fase4 fill:#1a1a2e,stroke:#f97316
    style Fase5 fill:#1a1a2e,stroke:#a78bfa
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

    D --> F[PATCH /users/me/avatar]
    F --> G{Upload para MinIO/S3}
    G -- Sucesso --> H[Avatar antigo deletado]
    H --> I[Novo avatarUrl salvo no User]
    I --> J[Avatar atualizado no UI]
    I --> K[localStorage + AuthContext atualizados]

    G -- Falha --> L[Erro: upload falhou]

    style E fill:#7f1d1d
    style L fill:#7f1d1d
    style J fill:#14532d
    style K fill:#14532d
```

---

## Fluxo de Autenticação

```mermaid
flowchart TD
    A[Usuário acessa /login] --> B[Preenche email + senha]
    B --> C[POST /auth/login]
    C --> D{Credenciais válidas?}

    D -- Sim --> E[API retorna JWT + user]
    D -- Não --> F[Erro 401: email/senha incorretos]

    E --> G[Token salvo no localStorage]
    G --> H[Cookie auth-token definido]
    H --> I[User salvo no AuthContext]
    I --> J[Redireciona para /dashboard]

    J --> K[Middleware verifica cookie]
    K --> L{Autenticado?}
    L -- Sim --> M[Acessa rota protegida]
    L -- Não --> N[Redireciona para /login]

    F --> A
    N --> A

    style F fill:#7f1d1d
    style M fill:#14532d
```

---

## Fluxo de Exclusão de Solicitação

```mermaid
flowchart TD
    A[Usuário clica Excluir] --> B{Diálogo de confirmação}
    B -- Cancela --> C[Fecha diálogo]
    B -- Confirma --> D[DELETE /requests/:id]
    D --> E{Autorizado?}

    E -- Sim --> F[StatusHistory deletado em cascade]
    F --> G[Attachments deletados]
    G --> H[Request deletado]
    H --> I[Card removido da lista]
    I --> J[Redireciona para lista]

    E -- Não --> K[Erro 403: não autorizado]

    style K fill:#7f1d1d
    style I fill:#14532d
```
