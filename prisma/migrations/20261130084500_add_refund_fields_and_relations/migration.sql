-- AlterTable
ALTER TABLE "TripRefund" ADD COLUMN "accountHolderName" TEXT,
ADD COLUMN "accountNumber" TEXT,
ADD COLUMN "approvedById" TEXT,
ADD COLUMN "bankName" TEXT,
ADD COLUMN "rejectedById" TEXT,
ADD COLUMN "transferProofUrl" TEXT;

-- CreateIndex
CREATE INDEX "TripRefund_status_createdAt_idx" ON "TripRefund"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "TripRefund" ADD CONSTRAINT "TripRefund_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripRefund" ADD CONSTRAINT "TripRefund_rejectedById_fkey" FOREIGN KEY ("rejectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
