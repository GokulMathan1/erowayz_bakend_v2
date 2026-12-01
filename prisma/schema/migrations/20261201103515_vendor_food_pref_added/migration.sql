-- CreateTable
CREATE TABLE "public"."VendorFoodPreference" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "foodPreferenceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorFoodPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VendorFoodPreference_vendorId_idx" ON "public"."VendorFoodPreference"("vendorId");

-- CreateIndex
CREATE INDEX "VendorFoodPreference_foodPreferenceId_idx" ON "public"."VendorFoodPreference"("foodPreferenceId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorFoodPreference_vendorId_foodPreferenceId_key" ON "public"."VendorFoodPreference"("vendorId", "foodPreferenceId");

-- AddForeignKey
ALTER TABLE "public"."VendorFoodPreference" ADD CONSTRAINT "VendorFoodPreference_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "public"."Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VendorFoodPreference" ADD CONSTRAINT "VendorFoodPreference_foodPreferenceId_fkey" FOREIGN KEY ("foodPreferenceId") REFERENCES "public"."FoodPreference"("id") ON DELETE CASCADE ON UPDATE CASCADE;
