import { expect } from '@jest/globals';
import type { PrismaClient } from '@prisma/client';
import type { HttpAgent } from '@condo-app/automation-framework';
import { SEED_PASSWORD, SEED_USERS } from '../e2e-env';

export async function login(
  agent: HttpAgent,
  email: string,
  password = SEED_PASSWORD,
) {
  const response = await agent
    .post('/auth/login')
    .send({ email, password })
    .expect(200);
  expect(response.body).toHaveProperty('user');
  return response;
}

export async function logout(agent: HttpAgent) {
  await agent.post('/auth/logout').expect(200);
}

export async function assertSeedData(prisma: PrismaClient) {
  const users = await prisma.user.findMany({
    where: { email: { in: Object.values(SEED_USERS) } },
    select: { email: true },
  });
  const found = new Set(users.map((user) => user.email));
  const missing = Object.values(SEED_USERS).filter(
    (email) => !found.has(email),
  );

  if (missing.length > 0) {
    throw new Error(
      `Seed e2e incompleto. Execute "npm run -w @condo-app/api prisma:seed". Faltando: ${missing.join(', ')}`,
    );
  }
}
