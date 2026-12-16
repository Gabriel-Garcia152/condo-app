# Diagrama de Casos de Uso

Casos de uso do **Condo Garcia** por ator. O diagrama usa Mermaid
(`flowchart`), que não tem notação UML nativa de casos de uso: atores são
representados por círculos, casos de uso por nós elípticos (`(["..."])`) e o
sistema por subgráficos de domínio.

> Transições de status e detalhes de cada fluxo estão em
> [`STATE_DIAGRAM.md`](STATE_DIAGRAM.md) e [`WORKFLOW.md`](WORKFLOW.md).
> A arquitetura está em [`COMPONENT_DIAGRAM.md`](COMPONENT_DIAGRAM.md) e
> [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Atores

| Ator | Papel efetivo | Escopo |
|---|---|---|
| Visitante | — | Não autenticado; cadastro, confirmação de e-mail, login e recuperação de senha |
| Morador | `RESIDENT` (vínculo) | Solicitações do condomínio ativo, avaliação e anexos |
| Síndico | `SYNDIC` (vínculo) | Gestão do condomínio, aprovação de orçamentos, membros e bloqueios |
| Prestador | `WORKER` (global) | Fila de cotação da sua área e execução das solicitações atribuídas |
| Administrador | `PLATFORM_ADMIN` (global) | Acesso global: condomínios, empresas, usuários, permissões e bloqueios |

> O papel efetivo é resolvido por `resolve-user-context.ts` (global tem
> precedência; caso contrário vale o papel do vínculo ativo). O prestador vê a
> fila apenas na sua `ServiceArea` e a execução apenas quando é o
> `assignedWorkerId`; bloqueios de condomínio (próprios ou da empresa) removem
> o acesso.

## Visão 1 — Conta, condomínio e administração

```mermaid
flowchart LR
    Visitante((Visitante))
    Morador((Morador))
    Sindico((Síndico))
    Prestador((Prestador))
    Admin((Administrador<br/>da plataforma))

    subgraph Conta["Autenticação e conta"]
        direction TB
        UC_Cadastro(["Cadastrar-se e<br/>confirmar e-mail"])
        UC_Entrar(["Entrar"])
        UC_Recuperar(["Recuperar senha"])
        UC_Sair(["Sair / renovar sessão"])
        UC_Perfil(["Editar perfil e avatar"])
    end

    subgraph Condo["Condomínio e vínculos"]
        direction TB
        UC_EntrarCond(["Solicitar entrada<br/>no condomínio"])
        UC_TrocarCond(["Alternar condomínio ativo"])
        UC_AprovarMembro(["Aprovar / rejeitar<br/>entrada de morador"])
        UC_GerirMembros(["Gerenciar membros<br/>(cargo e remoção)"])
        UC_Stats(["Ver estatísticas<br/>do condomínio"])
        UC_GerirCond(["Criar / editar / excluir<br/>condomínio"])
    end

    subgraph AdminDom["Administração"]
        direction TB
        UC_Empresas(["Gerenciar empresas"])
        UC_Usuarios(["Gerenciar usuários<br/>e permissões"])
        UC_Prospects(["Consultar entradas<br/>pendentes (prospects)"])
    end

    Visitante --> UC_Cadastro
    Visitante --> UC_Entrar
    Visitante --> UC_Recuperar

    Morador --> UC_Sair
    Sindico --> UC_Sair
    Prestador --> UC_Sair
    Admin --> UC_Sair

    Morador --> UC_Perfil
    Sindico --> UC_Perfil
    Prestador --> UC_Perfil
    Admin --> UC_Perfil

    Morador --> UC_EntrarCond
    Morador --> UC_TrocarCond
    Sindico --> UC_TrocarCond

    Sindico --> UC_AprovarMembro
    Admin --> UC_AprovarMembro
    Sindico --> UC_GerirMembros
    Admin --> UC_GerirMembros
    Sindico --> UC_Stats
    Admin --> UC_Stats
    Admin --> UC_GerirCond

    Admin --> UC_Empresas
    Admin --> UC_Usuarios
    Admin --> UC_Prospects
```

## Visão 2 — Solicitações, orçamentos, avaliação e bloqueios

```mermaid
flowchart LR
    Morador((Morador))
    Sindico((Síndico))
    Prestador((Prestador))
    Admin((Administrador<br/>da plataforma))

    subgraph Sol["Solicitações"]
        direction TB
        UC_Abrir(["Abrir solicitação<br/>com evidências"])
        UC_Listar(["Listar / consultar<br/>solicitações"])
        UC_Editar(["Editar solicitação"])
        UC_Status(["Transicionar status"])
        UC_Excluir(["Excluir solicitação"])
        UC_Anexar(["Anexar evidências"])
        UC_RemoverAnexo(["Remover anexo"])
    end

    subgraph Serv["Orçamentos e avaliação"]
        direction TB
        UC_Orcar(["Enviar / editar /<br/>excluir orçamento"])
        UC_AprovarOrc(["Aprovar orçamento"])
        UC_Avaliar(["Avaliar prestador"])
        UC_VerAval(["Consultar avaliação"])
    end

    subgraph Blq["Bloqueios"]
        direction TB
        UC_Bloquear(["Bloquear prestador<br/>ou empresa"])
        UC_Desbloquear(["Desbloquear"])
        UC_VerBlq(["Consultar bloqueios"])
    end

    Morador --> UC_Abrir
    Sindico --> UC_Abrir
    Admin --> UC_Abrir

    Morador --> UC_Listar
    Sindico --> UC_Listar
    Prestador --> UC_Listar
    Admin --> UC_Listar

    Morador --> UC_Editar
    Sindico --> UC_Editar
    Admin --> UC_Editar

    Sindico --> UC_Status
    Prestador --> UC_Status
    Admin --> UC_Status

    Sindico --> UC_Excluir
    Admin --> UC_Excluir

    Morador --> UC_Anexar
    Sindico --> UC_Anexar
    Prestador --> UC_Anexar
    Admin --> UC_Anexar

    Morador --> UC_RemoverAnexo
    Sindico --> UC_RemoverAnexo
    Admin --> UC_RemoverAnexo

    Prestador --> UC_Orcar
    Sindico --> UC_AprovarOrc
    Admin --> UC_AprovarOrc

    Morador --> UC_Avaliar
    Sindico --> UC_Avaliar

    Morador --> UC_VerAval
    Sindico --> UC_VerAval
    Prestador --> UC_VerAval
    Admin --> UC_VerAval

    Sindico --> UC_Bloquear
    Admin --> UC_Bloquear
    Sindico --> UC_Desbloquear
    Admin --> UC_Desbloquear
    Sindico --> UC_VerBlq
    Admin --> UC_VerBlq
```

## Casos de uso por ator

| Ator | Principais casos de uso |
|---|---|
| Visitante | Cadastro com confirmação de e-mail, login, recuperação de senha |
| Morador | Sair, perfil/avatar, solicitar entrada no condomínio, alternar condomínio ativo, abrir/listar/editar solicitações, anexar e remover evidências, avaliar prestador, consultar avaliação |
| Síndico | Sair, perfil/avatar, alternar condomínio ativo, aprovar/rejeitar entradas, gerenciar membros, ver estatísticas, abrir/listar/editar/excluir solicitações, transicionar status, anexar/remover evidências, aprovar orçamento, avaliar e consultar avaliação, bloquear/desbloquear/consultar bloqueios |
| Prestador | Sair, perfil/avatar, listar solicitações da sua área, transicionar solicitações atribuídas, anexar evidências, enviar/editar/excluir orçamento, consultar avaliação |
| Administrador | Sair, perfil/avatar, aprovar entradas, gerenciar membros e condomínios, ver estatísticas, abrir/listar/editar/excluir solicitações, transicionar status, anexar/remover evidências, aprovar orçamento, consultar avaliação, bloquear/desbloquear/consultar bloqueios, gerenciar empresas, usuários/permissões e prospects |

## Observações

- **Anexar** é permitido a morador, síndico, prestador e admin; **remover** anexo
  é restrito a morador, síndico e admin (`attachment.controller.ts`).
- **Transicionar status** depende da matriz de transições por papel em
  `request.service.ts` — o prestador só atua em solicitações atribuídas.
- O **prestador** não tem vínculo de condomínio: ele acessa a fila
  (`PENDING`/`BUDGETING`) por área e a execução quando `assignedWorkerId` é ele,
  respeitando bloqueios por prestador/empresa.
