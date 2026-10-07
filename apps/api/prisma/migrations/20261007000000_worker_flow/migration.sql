-- CreateEnum
CREATE TYPE "BudgetStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED');

-- AlterEnum
CREATE TYPE "ServiceArea_new" AS ENUM ('HYDRAULIC', 'ELECTRICAL', 'MASONRY', 'GARDENING', 'PAINTING', 'CLEANING', 'CARPENTRY');
ALTER TABLE "Request" ALTER COLUMN "area" TYPE "ServiceArea_new" USING (
  CASE WHEN "area"::text = 'CONSTRUCTION' THEN 'MASONRY'::"ServiceArea_new"
       ELSE "area"::text::"ServiceArea_new" END
);
ALTER TYPE "ServiceArea" RENAME TO "ServiceArea_old";
ALTER TYPE "ServiceArea_new" RENAME TO "ServiceArea";
DROP TYPE "public"."ServiceArea_old";

-- DropForeignKey
ALTER TABLE "Budget" DROP CONSTRAINT "Budget_requestId_fkey";

-- DropForeignKey
ALTER TABLE "Rating" DROP CONSTRAINT "Rating_requestId_fkey";

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_companyId_fkey";

-- DropIndex
DROP INDEX "User_companyId_idx";

-- AlterTable
ALTER TABLE "Budget" DROP COLUMN "isApproved",
ADD COLUMN     "status" "BudgetStatus" NOT NULL DEFAULT 'SUBMITTED';

-- AlterTable
ALTER TABLE "Rating" ADD COLUMN     "authorId" TEXT NOT NULL,
ADD COLUMN     "authorRole" "CondominiumRole" NOT NULL,
ADD COLUMN     "workerId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Request" ADD COLUMN     "assignedWorkerId" TEXT;

-- CreateTable
CREATE TABLE "CompanyMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "trade" "ServiceArea" NOT NULL,
    "ratingAvg" DECIMAL(2,1),
    "ratingCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CondominiumRestriction" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "companyId" TEXT,
    "workerId" TEXT,
    "addedById" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CondominiumRestriction_pkey" PRIMARY KEY ("id")
);

-- Backfill: ponteiros antigos User.companyId -> CompanyMembership
INSERT INTO "CompanyMembership" ("id", "userId", "companyId", "trade", "ratingCount", "createdAt", "updatedAt")
SELECT gen_random_uuid(), u."id", u."companyId", 'MASONRY', 0, now(), now()
FROM "User" u
WHERE u."companyId" IS NOT NULL;

-- AlterTable
ALTER TABLE "User" DROP COLUMN "companyId",
ADD COLUMN     "phone" VARCHAR(30);

-- CreateIndex
CREATE INDEX "CompanyMembership_companyId_idx" ON "CompanyMembership"("companyId");

-- CreateIndex
CREATE INDEX "CompanyMembership_trade_idx" ON "CompanyMembership"("trade");

-- CreateIndex
CREATE INDEX "CompanyMembership_userId_idx" ON "CompanyMembership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyMembership_userId_companyId_key" ON "CompanyMembership"("userId", "companyId");

-- CreateIndex
CREATE INDEX "CondominiumRestriction_condominiumId_idx" ON "CondominiumRestriction"("condominiumId");

-- CreateIndex
CREATE INDEX "CondominiumRestriction_companyId_idx" ON "CondominiumRestriction"("companyId");

-- CreateIndex
CREATE INDEX "CondominiumRestriction_workerId_idx" ON "CondominiumRestriction"("workerId");

-- CreateIndex
CREATE INDEX "Budget_status_idx" ON "Budget"("status");

-- CreateIndex
CREATE INDEX "Rating_workerId_idx" ON "Rating"("workerId");

-- CreateIndex
CREATE INDEX "Rating_authorId_idx" ON "Rating"("authorId");

-- CreateIndex
CREATE INDEX "Request_assignedWorkerId_idx" ON "Request"("assignedWorkerId");

-- AddForeignKey
ALTER TABLE "CompanyMembership" ADD CONSTRAINT "CompanyMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyMembership" ADD CONSTRAINT "CompanyMembership_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CondominiumRestriction" ADD CONSTRAINT "CondominiumRestriction_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CondominiumRestriction" ADD CONSTRAINT "CondominiumRestriction_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CondominiumRestriction" ADD CONSTRAINT "CondominiumRestriction_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CondominiumRestriction" ADD CONSTRAINT "CondominiumRestriction_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_assignedWorkerId_fkey" FOREIGN KEY ("assignedWorkerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;