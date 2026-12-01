/*
  Warnings:

  - You are about to drop the column `estimatedWaitTimeText` on the `BusinessLoadTier` table. All the data in the column will be lost.
  - You are about to drop the column `orderIndex` on the `BusinessLoadTier` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "public"."BusinessLoadTier_isActive_orderIndex_idx";

-- AlterTable
ALTER TABLE "public"."Banner" ALTER COLUMN "minApplyValue" DROP NOT NULL;

-- AlterTable
ALTER TABLE "public"."BusinessLoadTier" DROP COLUMN "estimatedWaitTimeText",
DROP COLUMN "orderIndex";

-- CreateIndex
CREATE INDEX "BusinessLoadTier_isActive_minOrders_idx" ON "public"."BusinessLoadTier"("isActive", "minOrders");
