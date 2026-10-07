-- Normaliza o escopo de quem tem `platformRole`.
--
-- A migração 20260927120000 trocou `ADMIN` por `PLATFORM_ADMIN` e o seed
-- deixou de vincular o admin a um condomínio, mas quem já existia ficou com
-- `User.condominiumId` apontando para um condomínio (item 2 da verificação da
-- seção 7 do plano).
--
-- O ponteiro é o escopo de leitura de toda a policy, então deixá-lo preenchido
-- em alguém cujo role efetivo é global é ambiguidade sem ganho: para
-- `PLATFORM_ADMIN` e `WORKER` o `assertCanAccessRequest` faz early-return e o
-- condomínio ativo não muda o que essa pessoa enxerga.
--
-- Memberships de quem tem `platformRole` NÃO são removidas aqui: na data desta
-- migração (2026-09-28) a seção 4.1 do plano tolerava platform admin com
-- vínculo aprovado (a roster de `findMembers` continuava listando quem é
-- legitimamente morador do prédio) e vínculo `PENDING` é inerte.
--
-- ATUALIZADO em 2026-09-30: essa tolerância foi revista. Nenhum cargo global tem
-- vínculo de condomínio, e a limpeza da membership legada de `admin@condo.app`
-- (Villa Verde) foi feita à mão no banco de desenvolvimento. O SQL acima não
-- muda.

UPDATE "User"
SET "condominiumId" = NULL
WHERE "platformRole" IS NOT NULL
  AND "condominiumId" IS NOT NULL;
