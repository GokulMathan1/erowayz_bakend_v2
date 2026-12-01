-- CreateEnum
CREATE TYPE "public"."BannerReactionType" AS ENUM ('LIKE', 'DISLIKE');

-- DropForeignKey
ALTER TABLE "public"."OrderBanner" DROP CONSTRAINT "OrderBanner_bannerId_fkey";

-- AlterTable
ALTER TABLE "public"."Banner" ADD COLUMN     "dislikesCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "likesCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "viewsCount" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."BannerItem" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."BannerVendorItem" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."BannerVendorItemsImage" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."KeywordBanner" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."Order" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."OrderBanner" ADD COLUMN     "bgImageRef" TEXT,
ADD COLUMN     "fgImageRef" TEXT,
ADD COLUMN     "offerType" "public"."OfferType",
ADD COLUMN     "offerValue" DOUBLE PRECISION,
ADD COLUMN     "originalPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "price" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "bannerId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "public"."OrderItem" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."OrderItemVendorServiceOption" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."OrderPayment" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "public"."BannerReaction" (
    "id" TEXT NOT NULL,
    "bannerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reactionType" "public"."BannerReactionType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BannerReaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."BannerView" (
    "id" TEXT NOT NULL,
    "bannerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BannerView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OrderBannerItem" (
    "id" TEXT NOT NULL,
    "orderBannerId" TEXT NOT NULL,
    "itemId" TEXT,
    "itemName" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "discountPrice" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderBannerItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OrderBannerVendorServiceOption" (
    "id" TEXT NOT NULL,
    "orderBannerId" TEXT NOT NULL,
    "vendorServiceOptionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderBannerVendorServiceOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BannerReaction_bannerId_idx" ON "public"."BannerReaction"("bannerId");

-- CreateIndex
CREATE INDEX "BannerReaction_userId_idx" ON "public"."BannerReaction"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BannerReaction_bannerId_userId_key" ON "public"."BannerReaction"("bannerId", "userId");

-- CreateIndex
CREATE INDEX "BannerView_bannerId_idx" ON "public"."BannerView"("bannerId");

-- CreateIndex
CREATE INDEX "BannerView_userId_idx" ON "public"."BannerView"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BannerView_bannerId_userId_key" ON "public"."BannerView"("bannerId", "userId");

-- CreateIndex
CREATE INDEX "OrderBannerItem_orderBannerId_idx" ON "public"."OrderBannerItem"("orderBannerId");

-- CreateIndex
CREATE INDEX "OrderBannerItem_itemId_idx" ON "public"."OrderBannerItem"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderBannerVendorServiceOption_orderBannerId_vendorServiceO_key" ON "public"."OrderBannerVendorServiceOption"("orderBannerId", "vendorServiceOptionId");

-- AddForeignKey
ALTER TABLE "public"."BannerReaction" ADD CONSTRAINT "BannerReaction_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "public"."Banner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BannerReaction" ADD CONSTRAINT "BannerReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BannerView" ADD CONSTRAINT "BannerView_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "public"."Banner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BannerView" ADD CONSTRAINT "BannerView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderBanner" ADD CONSTRAINT "OrderBanner_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "public"."Banner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderBannerItem" ADD CONSTRAINT "OrderBannerItem_orderBannerId_fkey" FOREIGN KEY ("orderBannerId") REFERENCES "public"."OrderBanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderBannerItem" ADD CONSTRAINT "OrderBannerItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "public"."Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderBannerVendorServiceOption" ADD CONSTRAINT "OrderBannerVendorServiceOption_vendorServiceOptionId_fkey" FOREIGN KEY ("vendorServiceOptionId") REFERENCES "public"."VendorServiceOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderBannerVendorServiceOption" ADD CONSTRAINT "OrderBannerVendorServiceOption_orderBannerId_fkey" FOREIGN KEY ("orderBannerId") REFERENCES "public"."OrderBanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
