import { INestApplication } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PrismaClient } from '@prisma/client';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { StorageServiceFacade } from '../../src/modules/storage/storage.service';
import type { StorageService } from '../../src/modules/storage/storage.interface';
import { SUPABASE_ADMIN_CLIENT } from '../../src/modules/auth/supabase/supabase.constants';
import { getE2eEmailPrefix, getE2ePrefix } from '../e2e-env';

export interface E2eContext {
  prisma: PrismaClient;
  storage: StorageService;
  admin: SupabaseClient;
}

export interface E2eCleanupResult {
  requests: number;
  attachments: number;
  users: number;
  condominiums: number;
  companies: number;
  restrictions: number;
}

export function getE2eContext(app: INestApplication): E2eContext {
  return {
    prisma: app.get(PrismaService),
    storage: app.get(StorageServiceFacade),
    admin: app.get<SupabaseClient>(SUPABASE_ADMIN_CLIENT),
  };
}

export async function cleanupE2eData(
  context: E2eContext,
  options: { prefix?: string; emailPrefix?: string } = {},
): Promise<E2eCleanupResult> {
  const { prisma, storage, admin } = context;
  const prefix = options.prefix ?? getE2ePrefix();
  const emailPrefix = options.emailPrefix ?? getE2eEmailPrefix();

  const users = await prisma.user.findMany({
    where: { email: { startsWith: emailPrefix } },
    select: { id: true },
  });
  const userIds = users.map((user) => user.id);

  const condominiums = await prisma.condominium.findMany({
    where: { name: { startsWith: prefix } },
    select: { id: true },
  });
  const condominiumIds = condominiums.map((condominium) => condominium.id);

  const companies = await prisma.company.findMany({
    where: { name: { startsWith: prefix } },
    select: { id: true },
  });
  const companyIds = companies.map((company) => company.id);

  const requests = await prisma.request.findMany({
    where: {
      OR: [
        { title: { startsWith: prefix } },
        { requesterId: { in: userIds } },
        { condominiumId: { in: condominiumIds } },
      ],
    },
    select: { id: true },
  });
  const requestIds = requests.map((request) => request.id);

  const attachments = await prisma.attachment.findMany({
    where: { requestId: { in: requestIds } },
    select: { storageKey: true },
  });
  for (const attachment of attachments) {
    await storage.delete(attachment.storageKey).catch(() => undefined);
  }

  const restrictions = await prisma.condominiumRestriction.deleteMany({
    where: {
      OR: [
        { reason: { startsWith: prefix } },
        { addedById: { in: userIds } },
        { workerId: { in: userIds } },
        { condominiumId: { in: condominiumIds } },
        { companyId: { in: companyIds } },
      ],
    },
  });

  await prisma.statusHistory.deleteMany({
    where: { requestId: { in: requestIds } },
  });
  await prisma.attachment.deleteMany({
    where: { requestId: { in: requestIds } },
  });
  await prisma.budget.deleteMany({
    where: { requestId: { in: requestIds } },
  });
  await prisma.rating.deleteMany({
    where: { requestId: { in: requestIds } },
  });
  const deletedRequests = await prisma.request.deleteMany({
    where: { id: { in: requestIds } },
  });

  await prisma.companyMembership.deleteMany({
    where: {
      OR: [{ userId: { in: userIds } }, { companyId: { in: companyIds } }],
    },
  });
  await prisma.condominiumMembership.deleteMany({
    where: {
      OR: [
        { userId: { in: userIds } },
        { condominiumId: { in: condominiumIds } },
      ],
    },
  });
  const deletedUsers = await prisma.user.deleteMany({
    where: { id: { in: userIds } },
  });
  for (const userId of userIds) {
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
  }

  const deletedCompanies = await prisma.company.deleteMany({
    where: { id: { in: companyIds } },
  });
  const deletedCondominiums = await prisma.condominium.deleteMany({
    where: { id: { in: condominiumIds } },
  });

  return {
    requests: deletedRequests.count,
    attachments: attachments.length,
    users: deletedUsers.count,
    condominiums: deletedCondominiums.count,
    companies: deletedCompanies.count,
    restrictions: restrictions.count,
  };
}
