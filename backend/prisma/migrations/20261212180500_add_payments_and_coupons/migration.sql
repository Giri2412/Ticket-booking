-- Add payment and coupon columns to Booking and create Coupon table
ALTER TABLE "Booking" ADD COLUMN "discountCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Booking" ADD COLUMN "couponCode" TEXT;
ALTER TABLE "Booking" ADD COLUMN "paymentMethod" TEXT NOT NULL DEFAULT 'CARD';
ALTER TABLE "Booking" ADD COLUMN "paymentBrand" TEXT;
ALTER TABLE "Booking" ADD COLUMN "paymentRef" TEXT;
ALTER TABLE "Booking" ADD COLUMN "paymentStatus" TEXT NOT NULL DEFAULT 'PAID';
ALTER TABLE "Booking" ADD COLUMN "cardLast4" TEXT;

CREATE TABLE "Coupon" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "discountType" TEXT NOT NULL DEFAULT 'PERCENT',
    "value" INTEGER NOT NULL,
    "maxUses" INTEGER NOT NULL DEFAULT 100,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");
