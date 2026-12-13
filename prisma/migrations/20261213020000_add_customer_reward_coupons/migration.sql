-- AlterTable
ALTER TABLE "Coupon" ADD COLUMN "customerId" TEXT,
ADD COLUMN "isReward" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "rewardSource" TEXT,
ADD COLUMN "rewardOrderCount" INTEGER;

-- CreateIndex
CREATE INDEX "Coupon_customerId_isReward_idx" ON "Coupon"("customerId", "isReward");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_customerId_rewardOrderCount_isReward_key" ON "Coupon"("customerId", "rewardOrderCount", "isReward");

-- AddForeignKey
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
