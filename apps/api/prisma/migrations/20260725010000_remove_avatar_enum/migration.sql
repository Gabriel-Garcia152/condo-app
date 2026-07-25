-- Create new enum type without AVATAR
CREATE TYPE "AttachmentType_new" AS ENUM ('ISSUE_EVIDENCE', 'BUDGET_DOC', 'WORK_PROOF', 'INVOICE');

-- Migrate data (no rows should use AVATAR, but handle gracefully)
UPDATE "Attachment" SET "type" = 'ISSUE_EVIDENCE' WHERE "type"::text = 'AVATAR';

-- Swap column to new type
ALTER TABLE "Attachment" ALTER COLUMN "type" DROP DEFAULT;
ALTER TABLE "Attachment" ALTER COLUMN "type" TYPE "AttachmentType_new" USING "type"::text::"AttachmentType_new";
ALTER TABLE "Attachment" ALTER COLUMN "type" SET DEFAULT 'ISSUE_EVIDENCE';

-- Drop old type and rename new
DROP TYPE "AttachmentType";
ALTER TYPE "AttachmentType_new" RENAME TO "AttachmentType";
