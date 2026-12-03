/*
  Warnings:

  - You are about to drop the `OrderFoodPreference` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `VendorFoodPreference` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."OrderFoodPreference" DROP CONSTRAINT "OrderFoodPreference_foodPreferenceId_fkey";

-- DropForeignKey
ALTER TABLE "public"."OrderFoodPreference" DROP CONSTRAINT "OrderFoodPreference_orderId_fkey";

-- DropForeignKey
ALTER TABLE "public"."VendorFoodPreference" DROP CONSTRAINT "VendorFoodPreference_foodPreferenceId_fkey";

-- DropForeignKey
ALTER TABLE "public"."VendorFoodPreference" DROP CONSTRAINT "VendorFoodPreference_vendorId_fkey";

-- AlterTable
ALTER TABLE "public"."CartItem" ADD COLUMN     "instruction" TEXT;

-- AlterTable
ALTER TABLE "public"."OrderItem" ADD COLUMN     "instruction" TEXT;

-- DropTable
DROP TABLE "public"."OrderFoodPreference";

-- DropTable
DROP TABLE "public"."VendorFoodPreference";

-- CreateTable
CREATE TABLE "public"."ItemFoodPreference" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "foodPreferenceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ItemFoodPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CartItemFoodPreference" (
    "id" TEXT NOT NULL,
    "cartItemId" TEXT NOT NULL,
    "foodPreferenceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CartItemFoodPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OrderItemFoodPreference" (
    "id" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "foodPreferenceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderItemFoodPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ItemFoodPreference_itemId_idx" ON "public"."ItemFoodPreference"("itemId");

-- CreateIndex
CREATE INDEX "ItemFoodPreference_foodPreferenceId_idx" ON "public"."ItemFoodPreference"("foodPreferenceId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemFoodPreference_itemId_foodPreferenceId_key" ON "public"."ItemFoodPreference"("itemId", "foodPreferenceId");

-- CreateIndex
CREATE INDEX "CartItemFoodPreference_cartItemId_idx" ON "public"."CartItemFoodPreference"("cartItemId");

-- CreateIndex
CREATE INDEX "CartItemFoodPreference_foodPreferenceId_idx" ON "public"."CartItemFoodPreference"("foodPreferenceId");

-- CreateIndex
CREATE UNIQUE INDEX "CartItemFoodPreference_cartItemId_foodPreferenceId_key" ON "public"."CartItemFoodPreference"("cartItemId", "foodPreferenceId");

-- CreateIndex
CREATE INDEX "OrderItemFoodPreference_orderItemId_idx" ON "public"."OrderItemFoodPreference"("orderItemId");

-- CreateIndex
CREATE INDEX "OrderItemFoodPreference_foodPreferenceId_idx" ON "public"."OrderItemFoodPreference"("foodPreferenceId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItemFoodPreference_orderItemId_foodPreferenceId_key" ON "public"."OrderItemFoodPreference"("orderItemId", "foodPreferenceId");

-- AddForeignKey
ALTER TABLE "public"."ItemFoodPreference" ADD CONSTRAINT "ItemFoodPreference_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "public"."Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ItemFoodPreference" ADD CONSTRAINT "ItemFoodPreference_foodPreferenceId_fkey" FOREIGN KEY ("foodPreferenceId") REFERENCES "public"."FoodPreference"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CartItemFoodPreference" ADD CONSTRAINT "CartItemFoodPreference_cartItemId_fkey" FOREIGN KEY ("cartItemId") REFERENCES "public"."CartItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CartItemFoodPreference" ADD CONSTRAINT "CartItemFoodPreference_foodPreferenceId_fkey" FOREIGN KEY ("foodPreferenceId") REFERENCES "public"."FoodPreference"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderItemFoodPreference" ADD CONSTRAINT "OrderItemFoodPreference_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "public"."OrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrderItemFoodPreference" ADD CONSTRAINT "OrderItemFoodPreference_foodPreferenceId_fkey" FOREIGN KEY ("foodPreferenceId") REFERENCES "public"."FoodPreference"("id") ON DELETE CASCADE ON UPDATE CASCADE;
