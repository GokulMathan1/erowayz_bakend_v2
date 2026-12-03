-- CreateTable
CREATE TABLE "public"."CartBannerItemFoodPreference" (
    "id" TEXT NOT NULL,
    "cartBannerId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "foodPreferenceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CartBannerItemFoodPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CartBannerItemFoodPreference_cartBannerId_idx" ON "public"."CartBannerItemFoodPreference"("cartBannerId");

-- CreateIndex
CREATE INDEX "CartBannerItemFoodPreference_itemId_idx" ON "public"."CartBannerItemFoodPreference"("itemId");

-- CreateIndex
CREATE INDEX "CartBannerItemFoodPreference_foodPreferenceId_idx" ON "public"."CartBannerItemFoodPreference"("foodPreferenceId");

-- CreateIndex
CREATE UNIQUE INDEX "CartBannerItemFoodPreference_cartBannerId_itemId_foodPrefer_key" ON "public"."CartBannerItemFoodPreference"("cartBannerId", "itemId", "foodPreferenceId");

-- AddForeignKey
ALTER TABLE "public"."CartBannerItemFoodPreference" ADD CONSTRAINT "CartBannerItemFoodPreference_cartBannerId_fkey" FOREIGN KEY ("cartBannerId") REFERENCES "public"."CartBanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CartBannerItemFoodPreference" ADD CONSTRAINT "CartBannerItemFoodPreference_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "public"."Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CartBannerItemFoodPreference" ADD CONSTRAINT "CartBannerItemFoodPreference_foodPreferenceId_fkey" FOREIGN KEY ("foodPreferenceId") REFERENCES "public"."FoodPreference"("id") ON DELETE CASCADE ON UPDATE CASCADE;
