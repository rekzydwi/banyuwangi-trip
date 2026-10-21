-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'BUYER');

-- CreateEnum
CREATE TYPE "PricingType" AS ENUM ('PER_PERSON', 'PER_GROUP');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TripScheduleStatus" AS ENUM ('OPEN', 'CLOSED', 'CANCELLED', 'DEPARTED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TripBookingStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "TripBookingPaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'FULLY_PAID');

-- CreateEnum
CREATE TYPE "TripBookingApproval" AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TripPaymentStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TripPaymentPurpose" AS ENUM ('FULL_PAYMENT', 'DOWN_PAYMENT', 'SETTLEMENT');

-- CreateEnum
CREATE TYPE "TripRefundStatus" AS ENUM ('REQUESTED', 'APPROVED', 'PROCESSED', 'REJECTED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "profileImage" TEXT,
    "profileImagePublicId" TEXT,
    "role" "Role" NOT NULL DEFAULT 'BUYER',
    "bio" TEXT,
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "suspensionReason" TEXT,
    "resetPasswordToken" TEXT,
    "resetPasswordExpires" TIMESTAMP(3),
    "emailNotifications" BOOLEAN NOT NULL DEFAULT true,
    "smsNotifications" BOOLEAN NOT NULL DEFAULT false,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trip" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "tagline" TEXT,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "durationDays" INTEGER NOT NULL DEFAULT 1,
    "durationNights" INTEGER NOT NULL DEFAULT 0,
    "durationLabel" TEXT NOT NULL DEFAULT '1 Hari',
    "meetingPointName" TEXT NOT NULL,
    "meetingPointAddress" TEXT NOT NULL,
    "meetingPointLat" DECIMAL(10,8),
    "meetingPointLng" DECIMAL(11,8),
    "includes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "excludes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "highlights" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "termsAndConditions" TEXT,
    "cancellationPolicy" TEXT,
    "coverImage" TEXT NOT NULL,
    "coverImagePublicId" TEXT,
    "status" "TripStatus" NOT NULL DEFAULT 'DRAFT',
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripImage" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "publicId" TEXT,
    "altText" TEXT,
    "caption" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripItineraryItem" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL DEFAULT 1,
    "timeSlot" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "locationName" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripItineraryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripPackageTier" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "pricingType" "PricingType" NOT NULL DEFAULT 'PER_PERSON',
    "basePrice" DECIMAL(12,2) NOT NULL,
    "minParticipants" INTEGER NOT NULL DEFAULT 1,
    "maxParticipants" INTEGER,
    "seatsPerUnit" INTEGER NOT NULL DEFAULT 1,
    "facilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripPackageTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripSchedule" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "departureDate" TIMESTAMP(3) NOT NULL,
    "returnDate" TIMESTAMP(3),
    "maxQuota" INTEGER NOT NULL,
    "bookedCount" INTEGER NOT NULL DEFAULT 0,
    "heldCount" INTEGER NOT NULL DEFAULT 0,
    "bookingCutoffAt" TIMESTAMP(3) NOT NULL,
    "allowLastMinute" BOOLEAN NOT NULL DEFAULT false,
    "requiresApprovalIfLastMinute" BOOLEAN NOT NULL DEFAULT true,
    "status" "TripScheduleStatus" NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripSchedulePackage" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "packageTierId" TEXT NOT NULL,
    "priceOverride" DECIMAL(12,2),
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripSchedulePackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripBooking" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "tripTitleSnapshot" TEXT NOT NULL,
    "departureDateSnapshot" TIMESTAMP(3) NOT NULL,
    "returnDateSnapshot" TIMESTAMP(3),
    "meetingPointSnapshot" TEXT NOT NULL,
    "cancellationPolicySnapshot" TEXT,
    "termsSnapshot" TEXT,
    "totalParticipants" INTEGER NOT NULL,
    "totalSeats" INTEGER NOT NULL,
    "subtotalAmount" DECIMAL(12,2) NOT NULL,
    "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "TripBookingStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "paymentStatus" "TripBookingPaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "approvalStatus" "TripBookingApproval" NOT NULL DEFAULT 'NOT_REQUIRED',
    "isLastMinute" BOOLEAN NOT NULL DEFAULT false,
    "approvalExpiresAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "rejectionReason" TEXT,
    "seatsHeld" INTEGER NOT NULL DEFAULT 0,
    "reservationExpiresAt" TIMESTAMP(3),
    "isDeposit" BOOLEAN NOT NULL DEFAULT false,
    "depositAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "settlementDueDate" TIMESTAMP(3),
    "customerName" TEXT NOT NULL,
    "customerEmail" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "specialRequests" TEXT,
    "cancellationReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripBookingItem" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "schedulePackageId" TEXT,
    "tierId" TEXT,
    "tierNameSnapshot" TEXT NOT NULL,
    "pricingTypeSnapshot" "PricingType" NOT NULL,
    "unitPriceSnapshot" DECIMAL(12,2) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "seatCount" INTEGER NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "participantDetails" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripBookingItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripPayment" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "purpose" "TripPaymentPurpose" NOT NULL DEFAULT 'FULL_PAYMENT',
    "midtransOrderId" TEXT NOT NULL,
    "midtransTransactionId" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "TripPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paymentMethod" TEXT,
    "paymentChannel" TEXT,
    "vaNumber" TEXT,
    "bank" TEXT,
    "billerCode" TEXT,
    "billKey" TEXT,
    "qrUrl" TEXT,
    "qrString" TEXT,
    "deepLinkUrl" TEXT,
    "fraudStatus" TEXT,
    "paymentInstructions" JSONB,
    "expiryTime" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "accountedAt" TIMESTAMP(3),
    "rawWebhook" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripRefund" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "paymentId" TEXT,
    "requestedAmount" DECIMAL(12,2) NOT NULL,
    "approvedAmount" DECIMAL(12,2),
    "processedAmount" DECIMAL(12,2),
    "status" "TripRefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "adminNotes" TEXT,
    "rejectionReason" TEXT,
    "gatewayRefundId" TEXT,
    "gatewayResponse" JSONB,
    "requestedById" TEXT NOT NULL,
    "processedById" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripRefund_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_resetPasswordToken_idx" ON "User"("resetPasswordToken");

-- CreateIndex
CREATE UNIQUE INDEX "Trip_slug_key" ON "Trip"("slug");

-- CreateIndex
CREATE INDEX "Trip_status_idx" ON "Trip"("status");

-- CreateIndex
CREATE INDEX "Trip_category_idx" ON "Trip"("category");

-- CreateIndex
CREATE INDEX "Trip_isFeatured_idx" ON "Trip"("isFeatured");

-- CreateIndex
CREATE INDEX "Trip_sortOrder_idx" ON "Trip"("sortOrder");

-- CreateIndex
CREATE INDEX "Trip_status_isFeatured_idx" ON "Trip"("status", "isFeatured");

-- CreateIndex
CREATE INDEX "TripImage_tripId_idx" ON "TripImage"("tripId");

-- CreateIndex
CREATE INDEX "TripImage_tripId_sortOrder_idx" ON "TripImage"("tripId", "sortOrder");

-- CreateIndex
CREATE INDEX "TripItineraryItem_tripId_idx" ON "TripItineraryItem"("tripId");

-- CreateIndex
CREATE INDEX "TripItineraryItem_tripId_dayNumber_sortOrder_idx" ON "TripItineraryItem"("tripId", "dayNumber", "sortOrder");

-- CreateIndex
CREATE INDEX "TripPackageTier_tripId_idx" ON "TripPackageTier"("tripId");

-- CreateIndex
CREATE INDEX "TripPackageTier_tripId_isActive_idx" ON "TripPackageTier"("tripId", "isActive");

-- CreateIndex
CREATE INDEX "TripSchedule_tripId_idx" ON "TripSchedule"("tripId");

-- CreateIndex
CREATE INDEX "TripSchedule_tripId_departureDate_idx" ON "TripSchedule"("tripId", "departureDate");

-- CreateIndex
CREATE INDEX "TripSchedule_departureDate_idx" ON "TripSchedule"("departureDate");

-- CreateIndex
CREATE INDEX "TripSchedule_status_idx" ON "TripSchedule"("status");

-- CreateIndex
CREATE INDEX "TripSchedule_status_departureDate_idx" ON "TripSchedule"("status", "departureDate");

-- CreateIndex
CREATE INDEX "TripSchedulePackage_scheduleId_idx" ON "TripSchedulePackage"("scheduleId");

-- CreateIndex
CREATE INDEX "TripSchedulePackage_packageTierId_idx" ON "TripSchedulePackage"("packageTierId");

-- CreateIndex
CREATE UNIQUE INDEX "TripSchedulePackage_scheduleId_packageTierId_key" ON "TripSchedulePackage"("scheduleId", "packageTierId");

-- CreateIndex
CREATE UNIQUE INDEX "TripBooking_orderNumber_key" ON "TripBooking"("orderNumber");

-- CreateIndex
CREATE INDEX "TripBooking_buyerId_idx" ON "TripBooking"("buyerId");

-- CreateIndex
CREATE INDEX "TripBooking_tripId_idx" ON "TripBooking"("tripId");

-- CreateIndex
CREATE INDEX "TripBooking_scheduleId_idx" ON "TripBooking"("scheduleId");

-- CreateIndex
CREATE INDEX "TripBooking_status_idx" ON "TripBooking"("status");

-- CreateIndex
CREATE INDEX "TripBooking_paymentStatus_idx" ON "TripBooking"("paymentStatus");

-- CreateIndex
CREATE INDEX "TripBooking_approvalStatus_idx" ON "TripBooking"("approvalStatus");

-- CreateIndex
CREATE INDEX "TripBooking_approvalExpiresAt_idx" ON "TripBooking"("approvalExpiresAt");

-- CreateIndex
CREATE INDEX "TripBooking_reservationExpiresAt_idx" ON "TripBooking"("reservationExpiresAt");

-- CreateIndex
CREATE INDEX "TripBooking_buyerId_status_idx" ON "TripBooking"("buyerId", "status");

-- CreateIndex
CREATE INDEX "TripBooking_createdAt_idx" ON "TripBooking"("createdAt");

-- CreateIndex
CREATE INDEX "TripBookingItem_bookingId_idx" ON "TripBookingItem"("bookingId");

-- CreateIndex
CREATE INDEX "TripBookingItem_schedulePackageId_idx" ON "TripBookingItem"("schedulePackageId");

-- CreateIndex
CREATE INDEX "TripBookingItem_tierId_idx" ON "TripBookingItem"("tierId");

-- CreateIndex
CREATE UNIQUE INDEX "TripPayment_midtransOrderId_key" ON "TripPayment"("midtransOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "TripPayment_midtransTransactionId_key" ON "TripPayment"("midtransTransactionId");

-- CreateIndex
CREATE INDEX "TripPayment_bookingId_idx" ON "TripPayment"("bookingId");

-- CreateIndex
CREATE INDEX "TripPayment_buyerId_idx" ON "TripPayment"("buyerId");

-- CreateIndex
CREATE INDEX "TripPayment_status_idx" ON "TripPayment"("status");

-- CreateIndex
CREATE INDEX "TripPayment_midtransOrderId_idx" ON "TripPayment"("midtransOrderId");

-- CreateIndex
CREATE INDEX "TripRefund_bookingId_idx" ON "TripRefund"("bookingId");

-- CreateIndex
CREATE INDEX "TripRefund_paymentId_idx" ON "TripRefund"("paymentId");

-- CreateIndex
CREATE INDEX "TripRefund_status_idx" ON "TripRefund"("status");

-- CreateIndex
CREATE INDEX "TripRefund_bookingId_status_idx" ON "TripRefund"("bookingId", "status");

-- AddForeignKey
ALTER TABLE "TripImage" ADD CONSTRAINT "TripImage_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripItineraryItem" ADD CONSTRAINT "TripItineraryItem_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripPackageTier" ADD CONSTRAINT "TripPackageTier_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSchedule" ADD CONSTRAINT "TripSchedule_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSchedulePackage" ADD CONSTRAINT "TripSchedulePackage_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "TripSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSchedulePackage" ADD CONSTRAINT "TripSchedulePackage_packageTierId_fkey" FOREIGN KEY ("packageTierId") REFERENCES "TripPackageTier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripBooking" ADD CONSTRAINT "TripBooking_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripBooking" ADD CONSTRAINT "TripBooking_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripBooking" ADD CONSTRAINT "TripBooking_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "TripSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripBooking" ADD CONSTRAINT "TripBooking_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripBookingItem" ADD CONSTRAINT "TripBookingItem_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "TripBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripBookingItem" ADD CONSTRAINT "TripBookingItem_schedulePackageId_fkey" FOREIGN KEY ("schedulePackageId") REFERENCES "TripSchedulePackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripBookingItem" ADD CONSTRAINT "TripBookingItem_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "TripPackageTier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripPayment" ADD CONSTRAINT "TripPayment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "TripBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripPayment" ADD CONSTRAINT "TripPayment_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripRefund" ADD CONSTRAINT "TripRefund_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "TripBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripRefund" ADD CONSTRAINT "TripRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "TripPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripRefund" ADD CONSTRAINT "TripRefund_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripRefund" ADD CONSTRAINT "TripRefund_processedById_fkey" FOREIGN KEY ("processedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
