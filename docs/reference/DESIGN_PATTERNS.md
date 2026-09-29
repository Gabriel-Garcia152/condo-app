# Padrões de Projeto

## 1. Modular Monolith (NestJS Modules)

O backend organiza a lógica em módulos NestJS, cada um encapsulando um domínio (auth, users, condominium, request, attachment). Módulos de infraestrutura (`prisma`, `storage`) são declarados como **globais** para evitar reimportação.

```typescript
@Global()
@Module({
  providers: [StorageServiceFacade],
  exports: [StorageServiceFacade],
})
export class StorageModule {}
```

Módulos globais atuais:
- **PrismaModule** — expõe `PrismaService`
- **StorageModule** — expõe `StorageServiceFacade`

**Benefício**: Separação clara de responsabilidades, testabilidade e potencial para extração futura para microsserviços.

---

## 2. Repository Pattern (via PrismaService)

O Prisma atua como camada de persistência. Cada service injeta `PrismaService` e faz chamadas diretas ao Prisma Client. Não há uma camada extra de repositório, pois o Prisma já abstrai o banco.

```typescript
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(filter: FilterUserDto) {
    return this.prisma.user.findMany({ where: filter });
  }
}
```

**Benefício**: Abstração do banco com tipagem forte gerada pelo Prisma.

---

## 3. Strategy Pattern (JWT + Storage)

Duas estratégias coexistem no projeto, ambas selecionadas em runtime:

### Token Verification Strategy

O Supabase Auth (GoTrue) é a **fonte de identidade**; a API apenas *verifica* o access token. A verificação tem duas camadas:

1. **Matemática (stateless)** — `JwtVerifierService` valida assinatura/claims via JWKS (`/auth/v1/.well-known/jwks.json`, cache 10 min) com fallback HS256 (`SUPABASE_JWT_SECRET`) quando o token é `HS256`. Usada pelo middleware de `/uploads`, sem round-trip ao banco.
2. **Banco (stateful)** — `JwtStrategy.validate()` recarrega o usuário do Postgres a cada request, para que `isActive` e o estado da membership reflitam o banco e não o token.

```typescript
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  async validate(payload: IJwtPayload): Promise<ICurrentUser> {
    // 1. extrai o token do cookie `auth-token` ou do header Bearer
    // 2. valida aud='authenticated', iss=${SUPABASE_URL}/auth/v1, clockTolerance: 30
    // 3. busca o usuário por `payload.sub` no Prisma
    //    → não encontrado  ⇒ UnauthorizedException('Sessão inválida')
    //    → isActive=false  ⇒ UnauthorizedException('Usuário inativo ou não encontrado')
    // 4. resolve CondominiumMembership.status
    return { id, email, role, condominiumId, companyId, isActive, membershipStatus };
  }
}
```

> **Por que o banco?** Sem o passo 3, desativar um usuário (`isActive`) ou revogar um acesso (`MembershipStatus`) exigiria esperar o token expirar. O custo é uma query por request — aceitável no volume atual.

### Storage Strategy

O armazenamento de arquivos usa dois drivers intercambiáveis via variável `STORAGE_DRIVER`:

```typescript
export interface StorageService {
  upload(file: UploadOptions): Promise<UploadResult>;
  delete(key: string): Promise<void>;
  getPublicUrl(): string;
}

export interface UploadOptions {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder: string;
}

export interface UploadResult {
  url: string;
  key: string;
}
```

- **S3StorageService** (`STORAGE_DRIVER=s3`) — upload/delete via AWS SDK para MinIO (`forcePathStyle: true`)
- **LocalStorageService** (`STORAGE_DRIVER=local`) — salva em `./uploads/`, servido via `express.static`, com guarda contra path traversal
- **StorageServiceFacade** — fachada que delega para o driver correto, resolvida via DI

```typescript
@Injectable()
export class StorageServiceFacade implements StorageService {
  constructor(private readonly s3: S3StorageService, private readonly local: LocalStorageService) {}

  private get driver() {
    return this.config.get<string>('STORAGE_DRIVER') === 'local' ? this.local : this.s3;
  }
  // upload/delete/getPublicUrl delegam para this.driver
}
```

**Benefício**: Permite trocar estratégia de auth (GoTrue → OAuth2) ou storage (S3 → GCS) sem alterar controllers.

---

## 4. Guard Pattern (RBAC)

Dois guards encadeados controlam acesso:

1. **JwtAuthGuard** — autenticação (valida JWT)
2. **RolesGuard** — autorização (verifica `@Roles()` decorator no handler)

```typescript
@Roles(GlobalRole.PLATFORM_ADMIN, CondominiumRole.SYNDIC)
@UseGuards(JwtAuthGuard, RolesGuard)
@Post()
create(@Body() dto: CreateCondominiumDto) { ... }
```

**Benefício**: Separa autenticação de autorização; reutilizável em qualquer endpoint.

---

## 5. Decorator Pattern (Metadados + Parâmetros)

- **`@Roles(...)`**: define metadados de roles permitidas no handler.
- **`@CurrentUser()`**: extrai usuário autenticado do `request.user`.

```typescript
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ICurrentUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  }
);
```

**Benefício**: Evita repetição de código e mantém controllers limpos.

---

## 6. DTO Pattern (Data Transfer Objects)

No backend, cada operação tem DTOs de entrada (validação via `class-validator`) e de resposta (serialização). No frontend, os inputs do `shared-types` servem como contratos.

```typescript
// Entrada
export class CreateCondominiumDto implements ICreateCondominiumInput {
  @IsString() @IsNotEmpty() name!: string;
  @IsString() @IsNotEmpty() @IsCnpj() cnpj!: string;
  @ValidateNested() address!: AddressDto;
}

// Resposta
export class CondominiumResponseDto implements ICondominium {
  @Expose() id!: string;
  @Expose() name!: string;
}
```

**Benefício**: Validação na borda, isolamento entre camadas, documentação automática via Swagger.

---

## 7. Finite State Machine (Status Transitions)

As transições de status de solicitação são modeladas como uma **matriz de adjacência** indexada por role. Cada role tem acesso explícito a quais status pode transitar:

```typescript
// `EffectiveRole` é a união de `GlobalRole` e `CondominiumRole`: a matriz
// indexa pelo papel efetivo devolvido em `req.user.role`, não por coluna.
const ALLOWED_TRANSITIONS: Record<
  EffectiveRole,
  Record<RequestStatus, RequestStatus[]>
> = {
  [GlobalRole.PLATFORM_ADMIN]: {
    [RequestStatus.OPEN]: [RequestStatus.PENDING, RequestStatus.CANCELED],
    [RequestStatus.PENDING]: [RequestStatus.BUDGETING, RequestStatus.CANCELED],
    [RequestStatus.BUDGETING]: [RequestStatus.APPROVED, RequestStatus.OPEN],
    [RequestStatus.APPROVED]: [RequestStatus.IN_PROGRESS, RequestStatus.CANCELED],
    [RequestStatus.IN_PROGRESS]: [RequestStatus.VALIDATING],
    [RequestStatus.VALIDATING]: [RequestStatus.COMPLETED, RequestStatus.ADJUSTING],
    [RequestStatus.ADJUSTING]: [RequestStatus.BUDGETING],
    [RequestStatus.COMPLETED]: [],
    [RequestStatus.CANCELED]: [],
  },
  [CondominiumRole.SYNDIC]: {
    [RequestStatus.OPEN]: [RequestStatus.PENDING, RequestStatus.COMPLETED, RequestStatus.CANCELED],
    // SYNDIC pode resolver direto em qualquer etapa
  },
  [GlobalRole.WORKER]: {
    [RequestStatus.APPROVED]: [RequestStatus.IN_PROGRESS],
    [RequestStatus.IN_PROGRESS]: [RequestStatus.VALIDATING],
    // WORKER só executa
  },
  [CondominiumRole.RESIDENT]: {
    // RESIDENT apenas visualiza — sem transições
  },
};
```

**Benefício**: Regras de negócio declarativas, fáceis de auditar e modificar. Cada transição persiste em `StatusHistory` para rastreabilidade.

---

## 8. Context Pattern (React Context)

O estado de autenticação é gerenciado via React Context (`AuthProvider`), que expõe:

```typescript
interface AuthContextType {
  user: IUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (data: ILoginInput) => Promise<void>;
  register: (data: ICreateUserInput) => Promise<void>;
  verifyEmail: (data: IVerifyEmailInput) => Promise<void>;
  logout: () => void;
  updateUser: (data: Partial<IUser>) => void;
}
```

**Não há `token` no contexto nem nada de sessão no `localStorage`.** A sessão vive exclusivamente em cookies httpOnly (`auth-token` + `auth-refresh-token`) que o browser envia sozinho (`withCredentials: true`) — o JavaScript da aplicação nunca tem acesso ao token.

O provider chama `GET /users/me` no mount para reidratar `user` a partir do cookie. O `updateUser` permite refletir avatar/nome sem refazer login, sincronizando o contexto (e o componente) — não o storage.

O único uso de `localStorage` no frontend é o `next-themes`, para persistir o tema.

**Benefício**: Estado global sem dependências externas (Redux/Zustand), simples e suficiente para o domínio atual.

---

## 9. Interceptor Pattern (Axios)

O Axios usa interceptors de **response** para manter a sessão viva de forma transparente:

```typescript
// Duas instâncias: `api` (toda chamada) e `refreshApi` (só o refresh, para
// não entrar no próprio interceptor que dispara o refresh)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status !== 401) return Promise.reject(error);
    if (alreadyRetried) return Promise.reject(error);            // evita loop
    if (AUTH_PAGES.includes(window.location.pathname)) return Promise.reject(error);

    // promise lock: N requisições concorrentes → 1 único refresh
    const refreshed = await (refreshPromise ??= doRefresh().finally(() => (refreshPromise = null)));
    if (refreshed) return api(error.config);                    // replay do original

    await logoutService();                                      // POST /auth/logout
    if (!isRedirectingToLogin) window.location.href = '/login';
    return Promise.reject(error);
  }
);
```

- **Request**: nada é injetado. A autenticação é implícita no cookie.
- **Response**: em `401`, tenta `POST /auth/refresh` uma única vez; em sucesso faz replay da requisição original; em falha encerra a sessão no servidor e redireciona.

**Benefício**: Centraliza a renovação de sessão sem poluir chamadas individuais e sem expor tokens ao cliente.

---

## 10. Shared Types Pattern (Contratos Compartilhados)

Tipos e interfaces são definidos em `packages/shared-types` e consumidos por ambos os lados. Backend os implementa nos DTOs; frontend os usa para tipagem de chamadas API.

```typescript
// shared-types define
// `platformRole` e `role` são mutuamente exclusivos: sem `platformRole`, a
// pessoa é morador/síndico e `condominiumId` é obrigatório.
export interface ICreateUserInput {
  name: string; email: string; password: string;
  platformRole?: GlobalRole;
  role?: CondominiumRole;
  condominiumId?: string;
  companyId?: string;
}

// Backend implementa
export class CreateUserDto implements ICreateUserInput { ... }

// Frontend consome
async function createUser(data: ICreateUserInput): Promise<IUser> { ... }
```

**Benefício**: Contrato único entre frontend e backend, evitando divergência de tipos.

---

## 11. Monorepo com Turborepo

O Turborepo orquestra pipelines com cache inteligente e paralelismo. O `turbo.json` usa a chave **`tasks`** (não `pipeline`):

```json
{
  "globalEnv": ["API_URL"],
  "tasks": {
    "dev":     { "dependsOn": ["^build"], "cache": false, "persistent": true },
    "lint":    { "outputs": [] },
    "typecheck": { "dependsOn": ["^typecheck"], "outputs": [] },
    "test":    { "dependsOn": ["typecheck", "^test"], "outputs": ["coverage/**"] },
    "build":   { "dependsOn": ["^build"], "outputs": ["dist/**", ".next/**"] },
    "docker":  { "dependsOn": ["build"], "cache": false }
  }
}
```

Pontos que importam:
- `^build` roda o build das **dependências** (ex.: `shared-types`) antes do app que as consome
- `test` depende de `typecheck` do próprio workspace, então tipagem quebrada falha antes dos testes
- `API_URL` está em `globalEnv` para que alterações nele invalidem o cache de `build` do web
- `npm run -w web build` **não** dispara `test` — build e testes são independentes no grafo

**Benefício**: Builds incrementais, cache entre execuções, dependências explícitas entre pacotes.

---

## 12. Error Handler Pattern (Frontend)

Funções especializadas extraem mensagens de erro amigáveis de diferentes códigos HTTP:

```typescript
export function getLoginErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (error.response?.status === 401) return 'Email ou senha incorretos.';
    if (error.response?.status === 404) return 'Usuário não encontrado.';
  }
  return 'Erro ao fazer login. Tente novamente.';
}
```

**Benefício**: Experiência de usuário consistente; isolamento da lógica de mensagens de erro.

---

## 13. Cascade Delete Pattern ($transaction)

A exclusão de solicitações segue uma ordem estrita dentro de uma transação Prisma para garantir integridade referencial no nível da aplicação:

```typescript
async remove(id: string): Promise<void> {
  await this.assertCanAccessRequest(id);              // authorize + 404 se não existir
  await this.prisma.$transaction([
    this.prisma.statusHistory.deleteMany({ where: { requestId: id } }),
    this.prisma.budget.deleteMany({ where: { requestId: id } }),
    this.prisma.attachment.deleteMany({ where: { requestId: id } }),
    this.prisma.rating.deleteMany({ where: { requestId: id } }),
    this.prisma.request.delete({ where: { id } }),
  ]);
}
```

**Ordem de exclusão**: StatusHistory → Budget → Attachment → Rating → Request

**Benefício**: Exclusão segura e atômica. O `$transaction` garante que todas as operações succeedam ou falhem juntas. A deleção é feita no service layer (não via cascade do banco) para manter controle explícito.

> Os objetos do storage **não** são removidos aqui: os registros `Attachment` são apagados, mas os arquivos permanecem no MinIO. É uma lacuna conhecida.

---

## 14. Upload/Attachment Pattern

O fluxo de upload segue um padrão consistente tanto para anexos de solicitações quanto para avatares:

```
Frontend: FormData.append("file", file)
  → Multer: valida tipo (fileFilter) + tamanho (limits)
    → Service: delega para StorageServiceFacade.upload()
      → Driver (S3/Local): salva arquivo, retorna { url, key }
        → Prisma: cria registro com metadados (originalName, mimeType, size, storageKey)
          → Response com URL pública
```

**Diferenças por contexto:**

| Contexto | Endpoint | Max Size | Pasta | Validação |
|----------|----------|----------|-------|-----------|
| Anexo de solicitação | `POST /attachments` | `MAX_FILE_SIZE` (env) | `requests/` | image/* |
| Avatar de usuário | `PATCH /users/me/avatar` | `AVATAR_MAX_FILE_SIZE` (env) | `avatars/` | image/* |

**Benefício**: Lógica de upload centralizada e reutilizável. Validação em duas camadas (client + server). Storage abstraído pelo Strategy pattern.

---

## 15. Key Extraction Pattern (getPublicUrl)

A extração de chaves de storage usa `getPublicUrl()` como ponto único de verdade, evitando parsing frágil de URLs:

```typescript
// Antes (frágil):
const oldKey = user.avatarUrl.split('/').slice(-2).join('/');

// Depois (robusto):
const publicUrl = this.storage.getPublicUrl();
const oldKey = user.avatarUrl.replace(publicUrl + '/', '');
```

**Benefício**: Resiliente a mudanças no formato de URL. O `getPublicUrl()` é definido uma vez por driver e usado em todo o código que precisa extrair chaves.
