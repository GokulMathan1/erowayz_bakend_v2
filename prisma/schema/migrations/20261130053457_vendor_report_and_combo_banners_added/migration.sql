-- CreateEnum
CREATE TYPE "public"."VendorReportStatus" AS ENUM ('PENDING', 'VIEWED', 'ACCEPTED', 'DECLINED', 'RESOLVED');

-- CreateTable
CREATE TABLE "public"."BannerItem" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "bannerId" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BannerItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CartBanner" (
    "id" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "bannerId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CartBanner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CartBannerVendorServiceOption" (
    "id" TEXT NOT NULL,
    "cartBannerId" TEXT NOT NULL,
    "vendorServiceOptionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CartBannerVendorServiceOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OrderBanner" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "bannerId" TEXT NOT NULL,
    "bannerName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "discountApplied" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderBanner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."VendorReport" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "orderId" TEXT,
    "bookingId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "public"."VendorReportStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BannerItem_bannerId_idx" ON "public"."BannerItem"("bannerId");

-- CreateIndex
CREATE INDEX "BannerItem_itemId_idx" ON "public"."BannerItem"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "BannerItem_itemId_bannerId_key" ON "public"."BannerItem"("itemId", "bannerId");

-- CreateIndex
CREATE INDEX "CartBanner_cartId_idx" ON "public"."CartBanner"("cartId");

-- CreateIndex
CREATE INDEX "CartBanner_bannerId_idx" ON "public"."CartBanner"("bannerId");

-- CreateIndex
CREATE UNIQUE INDEX "CartBanner_cartId_bannerId_key" ON "public"."CartBanner"("cartId", "bannerId");

-- CreateIndex
CREATE UNIQUE INDEX "CartBannerVendorServiceOption_cartBannerId_vendorServiceOpt_key" ON "public"."CartBannerVendorServiceOption"("cartBannerId", "vendorServiceOptionId");

-- CreateIndex
CREATE INDEX "OrderBanner_orderId_idx" ON "public"."OrderBanner"("orderId");

-- CreateIndex
CREATE INDEX "OrderBanner_bannerId_idx" ON "public"."OrderBanner"("bannerId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorReport_orderId_key" ON "public"."VendorReport"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorReport_bookingId_key" ON "public"."VendorReport"("bookingId");

-- CreateIndex
CREATE INDEX "VendorReport_vendorId_status_idx" ON "public"."VendorReport"("vendorId", "status");

-- CreateIndex
CREATE INDEX "VendorReport_status_createdAt_idx" ON "public"."VendorReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "VendorReport_orderId_idx" ON "public"."VendorReport"("orderId");

-- CreateIndex
CREATE INDEX "VendorReport_bookingId_idx" ON "public"."VendorReport"("bookingId");

-- AddForeignKey
ALTER TABLE "public"."BannerItem" ADD CONSTRAINT "BannerItem_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "public"."Banner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BannerItem" ADD CONSTRAINT "BannerItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "public"."Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CartBanner" ADD CONSTRAINT "CartBanner_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "public"."Cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CartBanner" ADD CONSTRAINT "CartBanner_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "public"."Banner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CartBannerVendorServiceOption" ADD CONSTRAINT "CartBannerVendorServiceOption_vendorServiceOptionId_fkey" FOREIGN KEY ("vendorServiceOptionId") REFERENCES "public"."VendorServiceOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CartBannerVendorServiceOption" ADD CONSTRAINT "CartBannerVendorServiceOption_cartBannerId_fkey" FOREIGN KEY ("cartBannerId") REFERENCES "public"."CartBanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderBanner" ADD CONSTRAINT "OrderBanner_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderBanner" ADD CONSTRAINT "OrderBanner_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "public"."Banner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VendorReport" ADD CONSTRAINT "VendorReport_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "public"."Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VendorReport" ADD CONSTRAINT "VendorReport_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VendorReport" ADD CONSTRAINT "VendorReport_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "public"."Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
