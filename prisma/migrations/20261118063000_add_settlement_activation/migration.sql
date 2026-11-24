-- AlterTable
ALTER TABLE "TripBooking" ADD COLUMN "settlementAllowed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "settlementActivatedAt" TIMESTAMP(3),
ADD COLUMN "settlementActivatedById" TEXT,
ADD COLUMN "settlementDeadline" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "TripBooking_settlementAllowed_idx" ON "TripBooking"("settlementAllowed");

-- AddForeignKey
ALTER TABLE "TripBooking" ADD CONSTRAINT "TripBooking_settlementActivatedById_fkey" FOREIGN KEY ("settlementActivatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
