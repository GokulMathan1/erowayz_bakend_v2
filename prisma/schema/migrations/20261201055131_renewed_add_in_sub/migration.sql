-- AlterTable
ALTER TABLE "public"."VendorSubscription" ADD COLUMN     "isRenewed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "renewalAlertSent" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "VendorSubscription_vendorId_isActive_isRenewed_endDate_idx" ON "public"."VendorSubscription"("vendorId", "isActive", "isRenewed", "endDate");
