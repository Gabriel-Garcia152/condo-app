/*
  Warnings:

  - Added the required column `mimeType` to the `Attachment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `originalName` to the `Attachment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `size` to the `Attachment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `storageKey` to the `Attachment` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
ALTER TYPE "AttachmentType" ADD VALUE 'AVATAR';

-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN     "mimeType" VARCHAR(50) NOT NULL,
ADD COLUMN     "originalName" VARCHAR(255) NOT NULL,
ADD COLUMN     "size" INTEGER NOT NULL,
ADD COLUMN     "storageKey" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "avatarUrl" TEXT;
