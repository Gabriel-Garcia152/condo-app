-- Divisão do enum UserRole em GlobalRole (escopo global) + CondominiumRole
-- (escopo por condomínio), e renomeação de User.role -> User.platformRole.
--
-- A ordem é obrigatória: os passos 3 e 4 leem User.role, que só é removido
-- no passo 6.

-- 1) tipos novos
CREATE TYPE "GlobalRole" AS ENUM ('PLATFORM_ADMIN', 'WORKER');
CREATE TYPE "CondominiumRole" AS ENUM ('RESIDENT', 'SYNDIC');

-- 2) colunas novas, nullable, para permitir migrar os dados
ALTER TABLE "User" ADD COLUMN "platformRole" "GlobalRole";
ALTER TABLE "CondominiumMembership" ADD COLUMN "role" "CondominiumRole";

-- 3) role global (lê User.role ANTES do drop).
--    ADMIN/WORKER são globais; RESIDENT/SYNDIC pertencem à membership.
UPDATE "User" SET "platformRole" = 'PLATFORM_ADMIN'::"GlobalRole" WHERE role = 'ADMIN';
UPDATE "User" SET "platformRole" = 'WORKER'::"GlobalRole" WHERE role = 'WORKER';

-- 4) role por condomínio: herda SYNDIC, nunca herda ADMIN/WORKER.
--    Um ADMIN/WORKER numa membership continua não sendo morador daquele
--    condomínio, então cai em RESIDENT.
UPDATE "CondominiumMembership" m
SET role = CASE WHEN u.role = 'SYNDIC' THEN 'SYNDIC'::"CondominiumRole"
                ELSE 'RESIDENT'::"CondominiumRole" END
FROM "User" u
WHERE u.id = m."userId";

-- 5) endurece a coluna da membership
ALTER TABLE "CondominiumMembership"
  ALTER COLUMN "role" SET NOT NULL,
  ALTER COLUMN "role" SET DEFAULT 'RESIDENT';

-- 6) derruba a coluna antiga e o enum órfão.
--    Nenhum outro modelo tem coluna de role, então "UserRole" fica sem uso.
ALTER TABLE "User" DROP COLUMN "role";
DROP TYPE "UserRole";

-- 7) CASCADE nas FKs da membership (eram RESTRICT).
--    Sem isso, excluir um usuário com vínculos ou um condomínio com membros
--    falha. Request.condominiumId permanece RESTRICT de propósito, para
--    proteger o histórico de solicitações.
ALTER TABLE "CondominiumMembership"
  DROP CONSTRAINT "CondominiumMembership_userId_fkey",
  ADD CONSTRAINT "CondominiumMembership_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  DROP CONSTRAINT "CondominiumMembership_condominiumId_fkey",
  ADD CONSTRAINT "CondominiumMembership_condominiumId_fkey"
    FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- 8) trigger handle_new_user(): a coluna User.role não existe mais, e
--    'RESIDENT' não é um valor de GlobalRole. O DEFAULT da membership
--    (passo 5) cobre o role do vínculo.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_condominium_id text;
BEGIN
  -- condominiumId chega no signup via raw_user_meta_data (user_metadata do frontend).
  -- As colunas de id são text (não uuid nativo), então a variável acompanha.
  v_condominium_id := NULLIF(new.raw_user_meta_data->>'condominiumId', '');

  INSERT INTO public."User" (id, name, email, "emailVerified", "condominiumId")
  VALUES (new.id,
          coalesce(new.raw_user_meta_data->>'name', ''),
          new.email,
          new.email_confirmed_at IS NOT NULL,
          v_condominium_id)
  ON CONFLICT (id) DO NOTHING;

  -- Membership PENDING criada no banco, atômica com o User.
  -- Nasce sem role explícito: o DEFAULT 'RESIDENT' cobre.
  IF v_condominium_id IS NOT NULL THEN
    INSERT INTO public."CondominiumMembership" (id, "userId", "condominiumId", status, role, "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), new.id, v_condominium_id, 'PENDING', 'RESIDENT', now(), now())
    ON CONFLICT ("userId", "condominiumId") DO NOTHING;
  END IF;

  RETURN new;
END;
$$;
