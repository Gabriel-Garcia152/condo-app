/*
  Warnings:

  - You are about to drop the column `passwordHash` on the `User` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "User" DROP COLUMN "passwordHash",
ADD COLUMN     "emailVerified" BOOLEAN NOT NULL DEFAULT false;

-- Trigger: cria User + CondominiumMembership(PENDING) atomicamente a partir de auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_condominium_id uuid;
BEGIN
  -- condominiumId chega no signup via raw_user_meta_data (user_metadata do frontend)
  v_condominium_id := NULLIF(new.raw_user_meta_data->>'condominiumId', '')::uuid;

  INSERT INTO public."User" (id, name, email, "emailVerified", "condominiumId", role)
  VALUES (new.id,
          coalesce(new.raw_user_meta_data->>'name', ''),
          new.email,
          new.email_confirmed_at IS NOT NULL,
          v_condominium_id,
          'RESIDENT')
  ON CONFLICT (id) DO NOTHING;

  -- Membership PENDING criada no banco, atômica com o User (elimina o gap do fluxo novo)
  IF v_condominium_id IS NOT NULL THEN
    INSERT INTO public."CondominiumMembership" (id, "userId", "condominiumId", status, "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), new.id, v_condominium_id, 'PENDING', now(), now())
    ON CONFLICT ("userId", "condominiumId") DO NOTHING;
  END IF;

  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Reflete confirmação de email em public.users
CREATE OR REPLACE FUNCTION public.handle_auth_user_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public."User"
  SET "emailVerified" = (new.email_confirmed_at IS NOT NULL)
  WHERE id = new.id::text;
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_update();
