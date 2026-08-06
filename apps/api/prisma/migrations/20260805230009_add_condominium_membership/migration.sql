-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_condominiumId_fkey";

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "condominiumId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "CondominiumMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'PENDING',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CondominiumMembership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CondominiumMembership_condominiumId_idx" ON "CondominiumMembership"("condominiumId");

-- CreateIndex
CREATE INDEX "CondominiumMembership_status_idx" ON "CondominiumMembership"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CondominiumMembership_userId_condominiumId_key" ON "CondominiumMembership"("userId", "condominiumId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CondominiumMembership" ADD CONSTRAINT "CondominiumMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CondominiumMembership" ADD CONSTRAINT "CondominiumMembership_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: aprova usuários já vinculados a um condomínio
INSERT INTO "CondominiumMembership" ("id", "userId", "condominiumId", "status", "createdAt", "updatedAt")
SELECT
  md5("id" || '-' || "condominiumId"),
  "id",
  "condominiumId",
  'APPROVED',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "User"
WHERE "condominiumId" IS NOT NULL
ON CONFLICT ("userId", "condominiumId") DO NOTHING;
