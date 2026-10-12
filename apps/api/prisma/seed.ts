/**
 * Seed de desenvolvimento via Supabase Auth (service role).
 *
 * Fluxo: cria condomínios/empresa no Prisma e usuários com
 * `auth.admin.createUser` (gera linha real em `auth.users`; o trigger
 * `handle_new_user()` popula `public.users` + membership PENDING). Depois a
 * syncinga ajusta role/companyId e aprova as memberships.
 *
 * Execução:
 *   DATABASE_URL=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run -w @condo-app/api prisma:seed
 *
 * Requer `supabase start` (local) e `prisma migrate deploy` aplicados.
 */
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  MembershipStatus,
  CondominiumRole,
  GlobalRole,
  type Condominium,
  type Company,
  type ServiceArea,
} from '@prisma/client';

const DEMO_PASSWORD = 'SenhaSegura123';

function getEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Faltando env ${name} para o seed.`);
  }
  return value;
}

async function createCondominium(
  prisma: PrismaClient,
  data: { name: string; cnpj: string; address: string },
): Promise<Condominium> {
  // Casa por CNPJ **ou** por nome, e não por CNPJ sozinho. O admin pode editar
  // o CNPJ pela tela de administração; com uma chave só, o próximo seed não
  // encontraria o registro e criaria um condomínio duplicado. O `update: {}`
  // mantém a edição do admin intacta — o seed não sobrescreve dado de produção.
  const existing = await prisma.condominium.findFirst({
    where: { OR: [{ cnpj: data.cnpj }, { name: data.name }] },
  });
  if (existing) {
    return existing;
  }
  return prisma.condominium.create({ data });
}

async function createCompany(
  prisma: PrismaClient,
  data: { name: string; cnpj: string },
): Promise<Company> {
  return prisma.company.upsert({
    where: { cnpj: data.cnpj },
    update: {},
    create: data,
  });
}

interface SeedUser {
  email: string;
  name: string;
  /** Role global. Omitir cria morador/síndico, com `role` no vínculo. */
  platformRole?: GlobalRole;
  /** Role do vínculo, quando não há `platformRole`. */
  role?: CondominiumRole;
  condominium?: Condominium;
  /** Prestador: vira vínculo de empresa (CompanyMembership). Requer `trade`. */
  company?: Company;
  trade?: ServiceArea;
  phone?: string;
  /** Aprova a membership PENDING criada pelo trigger (RESIDENT pendente fica PENDING). */
  approveMembership: boolean;
}

async function ensureUser(
  prisma: PrismaClient,
  admin: SupabaseClient,
  user: SeedUser,
): Promise<void> {
  const {
    email,
    name,
    platformRole,
    role,
    condominium,
    company,
    trade,
    phone,
    approveMembership,
  } = user;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`skip ${email} (já existe)`);
    return;
  }

  // Remove órfãos de auth.users (sem linha em public.users) para o trigger refazer
  // o sync do zero — idempotência garantida mesmo após limpar o banco Prisma.
  const { data: listed } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  const orphan = (listed?.users ?? []).find((u) => u.email === email);
  if (orphan) {
    await admin.auth.admin.deleteUser(orphan.id);
  }

  const userMetadata: Record<string, string> = { name };
  if (condominium) userMetadata.condominiumId = condominium.id;
  if (company) userMetadata.companyId = company.id;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: userMetadata,
  });

  if (error) {
    throw new Error(`createUser(${email}) falhou: ${error.message}`);
  }

  // O trigger criou User (platformRole null, emailVerified=true) + membership
  // PENDING (se condominiumId no metadata). Aqui ajusta a semântica real.
  await prisma.user.update({
    where: { id: data.user.id },
    data: { platformRole: platformRole ?? null, phone: phone ?? null },
  });

  if (company && trade) {
    await prisma.companyMembership.upsert({
      where: {
        userId_companyId: { userId: data.user.id, companyId: company.id },
      },
      update: { trade },
      create: { userId: data.user.id, companyId: company.id, trade },
    });
  }

  if (condominium && approveMembership) {
    await prisma.condominiumMembership.update({
      where: {
        userId_condominiumId: {
          userId: data.user.id,
          condominiumId: condominium.id,
        },
      },
      data: {
        status: MembershipStatus.APPROVED,
        role: role ?? CondominiumRole.RESIDENT,
        approvedAt: new Date(),
      },
    });
  }

  console.log(`created ${email} (${platformRole ?? role ?? 'RESIDENT'})`);
}

async function main(): Promise<void> {
  const databaseUrl = getEnv('DATABASE_URL');
  const supabaseUrl = getEnv('SUPABASE_URL');
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');

  const pool = new Pool({ connectionString: databaseUrl });
  const prisma = new PrismaClient({
    adapter: new PrismaPg(pool),
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const villaVerde = await createCondominium(prisma, {
    name: 'Residencial Villa Verde',
    cnpj: '12345678000190',
    address: 'Av. das Acácias, 100 — Jardins',
  });
  const horizonte = await createCondominium(prisma, {
    name: 'Condomínio Horizonte',
    cnpj: '98765432000110',
    address: 'Rua do Sol, 250 — Centro',
  });

  const alfa = await createCompany(prisma, {
    name: 'Manutenção Alfa Ltda',
    cnpj: '55544433000111',
  });

  const users: SeedUser[] = [
    {
      email: 'sindico@condo.app',
      name: 'Síndico Demo',
      role: CondominiumRole.SYNDIC,
      condominium: villaVerde,
      approveMembership: true,
    },
    {
      email: 'admin@condo.app',
      name: 'Administrador Demo',
      // Platform admin não tem vínculo: é global, não morador de um
      // condomínio (decisão 4.1 do plano).
      platformRole: GlobalRole.PLATFORM_ADMIN,
      approveMembership: false,
    },
    {
      email: 'morador@condo.app',
      name: 'Morador Demo',
      role: CondominiumRole.RESIDENT,
      condominium: villaVerde,
      approveMembership: true,
    },
    {
      email: 'pendente@condo.app',
      name: 'Residente Pendente',
      role: CondominiumRole.RESIDENT,
      condominium: villaVerde,
      approveMembership: false,
    },
    {
      email: 'prestador@condo.app',
      name: 'Prestador Demo',
      platformRole: GlobalRole.WORKER,
      company: alfa,
      trade: 'MASONRY' as ServiceArea,
      phone: '11999990001',
      approveMembership: false,
    },
    {
      email: 'eletricista@condo.app',
      name: 'Eletricista Demo',
      platformRole: GlobalRole.WORKER,
      company: alfa,
      trade: 'ELECTRICAL' as ServiceArea,
      phone: '11999990002',
      approveMembership: false,
    },
    {
      email: 'pintor@condo.app',
      name: 'Pintor Demo',
      platformRole: GlobalRole.WORKER,
      company: alfa,
      trade: 'PAINTING' as ServiceArea,
      phone: '11999990003',
      approveMembership: false,
    },
  ];

  for (const user of users) {
    await ensureUser(prisma, admin, user);
  }

  // Restrição de exemplo: eletricista bloqueado no Villa Verde (idempotente).
  const eletricista = await prisma.user.findUnique({
    where: { email: 'eletricista@condo.app' },
  });
  const sindico = await prisma.user.findUnique({
    where: { email: 'sindico@condo.app' },
  });
  if (eletricista && sindico) {
    const existing = await prisma.condominiumRestriction.findFirst({
      where: { condominiumId: villaVerde.id, workerId: eletricista.id },
    });
    if (!existing) {
      await prisma.condominiumRestriction.create({
        data: {
          condominiumId: villaVerde.id,
          workerId: eletricista.id,
          addedById: sindico.id,
          reason: 'Relatos de atraso no último serviço',
        },
      });
      console.log('restriction eletricista@condo.app em Villa Verde criada');
    }
  }

  console.log(`\nSeed concluído. Senha de demonstração: ${DEMO_PASSWORD}`);
  console.log(
    'Condomínios: Villa Verde (villa verde), Horizonte. Empresa: Manutenção Alfa.',
  );

  await prisma.$disconnect();
  await pool.end();
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});