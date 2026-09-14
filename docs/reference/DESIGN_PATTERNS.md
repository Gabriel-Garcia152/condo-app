# Padrões de Projeto

## 1. Modular Monolith (NestJS Modules)

O backend organiza a lógica em módulos NestJS, cada um encapsulando um domínio (auth, users, condominium, request, attachment). Módulos de infraestrutura (`prisma`, `password`, `storage`) são declarados como **globais** para evitar reimportação.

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
- **PasswordModule** — expõe `PasswordService`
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

### JWT Strategy

A autenticação usa Passport com estratégia JWT. A `JwtStrategy` implementa a lógica de validação do token:

```typescript
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  async validate(payload: IJwtPayload): Promise<ICurrentUser> {
    return { sub: payload.sub, email: payload.email, role: payload.role, condominiumId: payload.condominiumId };
  }
}
```

### Storage Strategy

O armazenamento de arquivos usa dois drivers intercambiáveis via variável `STORAGE_DRIVER`:

```typescript
export interface StorageService {
  upload(file: UploadOptions): Promise<UploadResult>;
  delete(key: string): Promise<void>;
  getPublicUrl(): string;
}
```

- **S3StorageService** (`STORAGE_DRIVER=s3`) — upload/delete via AWS SDK para MinIO
- **LocalStorageService** (`STORAGE_DRIVER=local`) — salva em `./uploads/`, servido via `express.static`
- **StorageServiceFacade** — fachada que delega para o driver correto

```typescript
@Injectable()
export class StorageServiceFacade implements StorageService {
  constructor(private readonly config: ConfigService) {
    const driver = this.config.get<string>('STORAGE_DRIVER');
    this.delegate = driver === 's3'
      ? new S3StorageService(config)
      : new LocalStorageService(config);
  }
}
```

**Benefício**: Permite trocar estratégia de auth (JWT → OAuth2) ou storage (S3 → GCS) sem alterar controllers.

---

## 4. Guard Pattern (RBAC)

Dois guards encadeados controlam acesso:

1. **JwtAuthGuard** — autenticação (valida JWT)
2. **RolesGuard** — autorização (verifica `@Roles()` decorator no handler)

```typescript
@Roles(UserRole.ADMIN, UserRole.SYNDIC)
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
const ALLOWED_TRANSITIONS: Record<UserRole, Record<RequestStatus, RequestStatus[]>> = {
  [UserRole.ADMIN]: {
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
  [UserRole.SYNDIC]: {
    [RequestStatus.OPEN]: [RequestStatus.PENDING, RequestStatus.COMPLETED, RequestStatus.CANCELED],
    // SYNDIC pode resolver direto em qualquer etapa
  },
  [UserRole.WORKER]: {
    [RequestStatus.APPROVED]: [RequestStatus.IN_PROGRESS],
    [RequestStatus.IN_PROGRESS]: [RequestStatus.VALIDATING],
    // WORKER só executa
  },
  [UserRole.RESIDENT]: {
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
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (data: ILoginInput) => Promise<void>;
  logout: () => void;
  updateUser: (data: Partial<IUser>) => void;
}
```

O `updateUser` permite atualizar dados do usuário (ex: avatar, nome) sem refazer login, sincronizando `state` + `localStorage`. O token é sincronizado entre `localStorage` e cookie para atender tanto o cliente React quanto o middleware Next.js.

**Benefício**: Estado global sem dependências externas (Redux/Zustand), simples e suficiente para o domínio atual.

---

## 9. Interceptor Pattern (Axios)

O Axios usa interceptors para:
- **Request**: injetar `Authorization: Bearer <token>` automaticamente.
- **Response**: capturar 401, limpar sessão (localStorage + cookie) e redirecionar para `/login`.

```typescript
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      document.cookie = "auth-token=; path=/; max-age=0";
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);
```

**Benefício**: Centraliza lógica de autenticação HTTP sem poluir chamadas individuais.

---

## 10. Shared Types Pattern (Contratos Compartilhados)

Tipos e interfaces são definidos em `packages/shared-types` e consumidos por ambos os lados. Backend os implementa nos DTOs; frontend os usa para tipagem de chamadas API.

```typescript
// shared-types define
export interface ICreateUserInput { name: string; email: string; password: string; role: UserRole; condominiumId: string; }

// Backend implementa
export class CreateUserDto implements ICreateUserInput { ... }

// Frontend consome
async function createUser(data: ICreateUserInput): Promise<IUser> { ... }
```

**Benefício**: Contrato único entre frontend e backend, evitando divergência de tipos.

---

## 11. Monorepo com Turborepo

O Turborepo orquestra pipelines com cache inteligente e paralelismo:

```json
{
  "pipeline": {
    "build": { "dependsOn": ["^build", "test"], "outputs": ["dist/**", ".next/**"] },
    "test": { "dependsOn": ["typecheck"] },
    "typecheck": { "dependsOn": ["^typecheck"] }
  }
}
```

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
  await this.findOne(id);
  await this.prisma.$transaction([
    this.prisma.statusHistory.deleteMany({ where: { requestId: id } }),
    this.prisma.attachment.deleteMany({ where: { requestId: id } }),
    this.prisma.request.delete({ where: { id } }),
  ]);
}
```

**Ordem de exclusão**: StatusHistory → Attachment → Request

**Benefício**: Exclusão segura e atômica. O `$transaction` garante que todas as operações succeedam ou falhem juntas. A deleção é feita no service layer (não via cascade do banco) para manter controle explícito.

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
