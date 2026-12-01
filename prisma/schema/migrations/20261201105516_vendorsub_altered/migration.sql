-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "public"."BillingPeriod" ADD VALUE 'TWO_WEEKS';
ALTER TYPE "public"."BillingPeriod" ADD VALUE 'THREE_MONTHS';
ALTER TYPE "public"."BillingPeriod" ADD VALUE 'SIX_MONTHS';
ALTER TYPE "public"."BillingPeriod" ADD VALUE 'YEARLY';
