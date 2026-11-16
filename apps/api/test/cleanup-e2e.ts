import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import { unlink } from 'fs/promises';
import { resolve } from 'path';
import { assertE2eEnvironment, loadE2eEnv } from './e2e-env';
import { cleanupE2eData } from './helpers/e2e-context';
import type { StorageService } from '../src/modules/storage/storage.interface';

loadE2eEnv({ generateRunId: false });
assertE2eEnvironment();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
const admin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const uploadDir = resolve(process.env.UPLOAD_DIR ?? './uploads');
const storage: StorageService = {
  upload: () => Promise.reject(new Error('Cleanup não faz upload')),
  delete: async (key: string) => {
    await unlink(resolve(uploadDir, key)).catch(() => undefined);
  },
  getPublicUrl: () => '',
  getSignedUrl: () => Promise.resolve(''),
};

async function main() {
  const result = await cleanupE2eData({ prisma, admin, storage });
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
