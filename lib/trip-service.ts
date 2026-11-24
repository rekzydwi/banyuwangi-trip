import { prisma } from "./prisma";
import { Prisma } from "@prisma/client";
import {
  checkMidtransStatus,
  verifyMidtransSignature,
  cancelMidtransTransaction,
} from "./midtrans";
import type {
  TripBookingCreateInput,
  TripBookingApprovalInput,
} from "./trip-validators";

// =============================================================================
// Helper Order Number Generator
// =============================================================================

export function generateTripOrderNumber(): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
  const randomChars = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `TRIP-${dateStr}-${randomChars}`;
}

// =============================================================================
// Down Payment (DP) Configuration & Snapshot Helpers
// =============================================================================

export type TripDepositType = "PERCENTAGE" | "FIXED";

export interface TripDepositConfig {
  type: TripDepositType;
  value: number;
}

export interface BookingDepositSnapshot {
  type: TripDepositType;
  value: number;
  scope: "PER_BOOKING";
  totalAmount: number;
  depositAmount: number;
  remainingBalance: number;
  calculatedAt: string;
}

const DP_CONFIG_TAG_PREFIX = "<!-- DP_CONFIG:";
const DP_CONFIG_TAG_SUFFIX = " -->";
const DP_SNAPSHOT_TAG_PREFIX = "<!-- DP_SNAPSHOT:";
const DP_SNAPSHOT_TAG_SUFFIX = " -->";

export function parseTripDepositConfig(
  termsAndConditions?: string | null
): TripDepositConfig {
  if (!termsAndConditions) {
    return { type: "PERCENTAGE", value: 50 };
  }

  const startIdx = termsAndConditions.indexOf(DP_CONFIG_TAG_PREFIX);
  if (startIdx === -1) {
    return { type: "PERCENTAGE", value: 50 };
  }

  const endIdx = termsAndConditions.indexOf(DP_CONFIG_TAG_SUFFIX, startIdx);
  if (endIdx === -1) {
    return { type: "PERCENTAGE", value: 50 };
  }

  try {
    const jsonStr = termsAndConditions.slice(
      startIdx + DP_CONFIG_TAG_PREFIX.length,
      endIdx
    );
    const parsed = JSON.parse(jsonStr);
    const type: TripDepositType =
      parsed.type === "FIXED" ? "FIXED" : "PERCENTAGE";
    const rawVal = Number(parsed.value);
    let value = isNaN(rawVal) ? 50 : rawVal;

    if (type === "PERCENTAGE") {
      if (value <= 0) value = 50;
      if (value > 100) value = 100;
    } else {
      if (value <= 0) value = 500000;
    }

    return { type, value };
  } catch {
    return { type: "PERCENTAGE", value: 50 };
  }
}

export function serializeTripDepositConfig(
  termsAndConditions: string | undefined | null,
  config: TripDepositConfig
): string {
  const cleanTerms = stripDepositConfigTag(termsAndConditions || "");
  const tag = `${DP_CONFIG_TAG_PREFIX}${JSON.stringify({
    type: config.type,
    value: config.value,
  })}${DP_CONFIG_TAG_SUFFIX}`;

  return cleanTerms ? `${tag}\n${cleanTerms}` : tag;
}

export function stripDepositConfigTag(text?: string | null): string {
  if (!text) return "";
  return text
    .replace(/<!-- DP_CONFIG:.*? -->\r?\n?/g, "")
    .replace(/<!-- DP_SNAPSHOT:.*? -->\r?\n?/g, "")
    .trim();
}

export function parseBookingDepositSnapshot(
  termsSnapshot?: string | null,
  fallbackBooking?: {
    isDeposit?: boolean;
    depositAmount?: Prisma.Decimal | number;
    totalAmount?: Prisma.Decimal | number;
    paidAmount?: Prisma.Decimal | number;
    createdAt?: Date | string;
  }
): BookingDepositSnapshot {
  if (termsSnapshot) {
    const startIdx = termsSnapshot.indexOf(DP_SNAPSHOT_TAG_PREFIX);
    if (startIdx !== -1) {
      const endIdx = termsSnapshot.indexOf(DP_SNAPSHOT_TAG_SUFFIX, startIdx);
      if (endIdx !== -1) {
        try {
          const jsonStr = termsSnapshot.slice(
            startIdx + DP_SNAPSHOT_TAG_PREFIX.length,
            endIdx
          );
          const parsed = JSON.parse(jsonStr);
          return {
            type: parsed.type === "FIXED" ? "FIXED" : "PERCENTAGE",
            value: Number(parsed.value) || 50,
            scope: "PER_BOOKING",
            totalAmount: Number(parsed.totalAmount) || 0,
            depositAmount: Number(parsed.depositAmount) || 0,
            remainingBalance: Number(parsed.remainingBalance) || 0,
            calculatedAt: parsed.calculatedAt || new Date().toISOString(),
          };
        } catch {}
      }
    }
  }

  // Fallback for legacy bookings
  const total = Number(fallbackBooking?.totalAmount || 0);
  const deposit = Number(fallbackBooking?.depositAmount || 0);
  const paid = Number(fallbackBooking?.paidAmount || 0);
  const remaining = Math.max(0, total - (paid > 0 ? paid : deposit));

  return {
    type: "PERCENTAGE",
    value: 50,
    scope: "PER_BOOKING",
    totalAmount: total,
    depositAmount: deposit,
    remainingBalance: remaining,
    calculatedAt: fallbackBooking?.createdAt
      ? new Date(fallbackBooking.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

export function formatBookingTermsWithSnapshot(
  terms: string,
  snapshot: BookingDepositSnapshot
): string {
  const cleanTerms = stripDepositConfigTag(terms);
  const snapshotTag = `${DP_SNAPSHOT_TAG_PREFIX}${JSON.stringify(
    snapshot
  )}${DP_SNAPSHOT_TAG_SUFFIX}`;
  return cleanTerms ? `${snapshotTag}\n${cleanTerms}` : snapshotTag;
}

// =============================================================================
// 1. Create Booking & Atomic Quota Reservation
// =============================================================================

export interface CreateBookingOptions {
  isDeposit?: boolean;
}

export async function createTripBooking(
  buyerId: string,
  input: TripBookingCreateInput,
  options?: CreateBookingOptions
) {
  return await prisma.$transaction(async (tx) => {
    // 1. Pessimistic row locking on schedule in PostgreSQL to serialize concurrent checkouts
    await tx.$queryRaw`SELECT id FROM "TripSchedule" WHERE id = ${input.scheduleId} FOR UPDATE`;

    // 2. Fetch Trip
    const trip = await tx.trip.findUnique({
      where: { id: input.tripId },
    });

    if (!trip) {
      throw new Error("Paket wisata trip tidak ditemukan");
    }

    if (trip.status !== "PUBLISHED") {
      throw new Error("Paket wisata trip belum dibuka untuk pemesanan publik");
    }

    // 3. Fetch Schedule along with Package Tiers (reading fresh committed state)
    const schedule = await tx.tripSchedule.findUnique({
      where: { id: input.scheduleId },
      include: {
        schedulePackages: {
          include: {
            packageTier: true,
          },
        },
      },
    });

    if (!schedule || schedule.tripId !== trip.id) {
      throw new Error("Jadwal keberangkatan tidak ditemukan untuk paket trip ini");
    }

    if (schedule.status !== "OPEN") {
      throw new Error("Jadwal keberangkatan ini telah ditutup atau dibatalkan");
    }

    // 3. Cutoff & Last-minute Logic
    const now = new Date();
    const departureTime = new Date(schedule.departureDate).getTime();
    if (now.getTime() >= departureTime) {
      throw new Error(
        "Pemesanan ditutup karena jadwal keberangkatan ini telah terlewat"
      );
    }

    const cutoffDate = new Date(schedule.bookingCutoffAt);
    const isCutoffPassed = now.getTime() > cutoffDate.getTime();
    let isLastMinute = false;
    let approvalStatus: "NOT_REQUIRED" | "PENDING" = "NOT_REQUIRED";
    let approvalExpiresAt: Date | null = null;

    if (isCutoffPassed) {
      if (!schedule.allowLastMinute) {
        throw new Error(
          "Pemesanan ditutup karena telah melewati batas waktu cutoff reservasi jadwal ini"
        );
      }

      isLastMinute = true;
      if (schedule.requiresApprovalIfLastMinute) {
        approvalStatus = "PENDING";
        // Approval expires at departure date or 24 hours from now, whichever is earlier
        const maxApprovalTime = now.getTime() + 24 * 60 * 60 * 1000;
        approvalExpiresAt = new Date(Math.min(departureTime, maxApprovalTime));
      }
    }

    // 4. Validate Items, Calculate Pricing & Required Seats
    let totalParticipants = 0;
    let totalSeats = 0;
    let subtotalAmount = 0;

    const validatedItems: Array<{
      schedulePackageId: string;
      tierId: string;
      tierNameSnapshot: string;
      pricingTypeSnapshot: "PER_PERSON" | "PER_GROUP";
      unitPriceSnapshot: number;
      quantity: number;
      seatCount: number;
      subtotal: number;
      participantDetails?: Prisma.InputJsonValue;
    }> = [];

    for (const item of input.items) {
      const schedulePkg = schedule.schedulePackages.find(
        (sp) => sp.id === item.schedulePackageId
      );

      if (!schedulePkg) {
        throw new Error(
          `Variasi paket dengan ID ${item.schedulePackageId} tidak valid untuk jadwal ini`
        );
      }

      if (!schedulePkg.isAvailable || !schedulePkg.packageTier.isActive) {
        throw new Error(
          `Variasi paket ${schedulePkg.packageTier.name} sedang tidak tersedia`
        );
      }

      const tier = schedulePkg.packageTier;
      const unitPrice =
        schedulePkg.priceOverride !== null
          ? Number(schedulePkg.priceOverride)
          : Number(tier.basePrice);

      let itemParticipants = 0;
      let itemSeats = 0;
      const itemSubtotal = unitPrice * item.quantity;

      if (tier.pricingType === "PER_PERSON") {
        if (item.quantity < tier.minParticipants) {
          throw new Error(
            `Jumlah peserta untuk paket ${tier.name} minimal ${tier.minParticipants} orang`
          );
        }
        if (tier.maxParticipants && item.quantity > tier.maxParticipants) {
          throw new Error(
            `Jumlah peserta untuk paket ${tier.name} maksimal ${tier.maxParticipants} orang`
          );
        }
        itemParticipants = item.quantity;
        itemSeats = item.quantity * tier.seatsPerUnit;
      } else {
        // PER_GROUP
        itemParticipants = tier.seatsPerUnit * item.quantity;
        itemSeats = tier.seatsPerUnit * item.quantity;
      }

      totalParticipants += itemParticipants;
      totalSeats += itemSeats;
      subtotalAmount += itemSubtotal;

      validatedItems.push({
        schedulePackageId: schedulePkg.id,
        tierId: tier.id,
        tierNameSnapshot: tier.name,
        pricingTypeSnapshot: tier.pricingType,
        unitPriceSnapshot: unitPrice,
        quantity: item.quantity,
        seatCount: itemSeats,
        subtotal: itemSubtotal,
        participantDetails: (item.participantDetails as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      });
    }

    // 5. Check Quota Availability & Hold Seats
    const currentOccupied = schedule.bookedCount + schedule.heldCount;
    if (currentOccupied + totalSeats > schedule.maxQuota) {
      const remaining = Math.max(0, schedule.maxQuota - currentOccupied);
      throw new Error(
        `Kuota kursi tidak mencukupi. Sisa kursi tersedia: ${remaining}, jumlah diminta: ${totalSeats}`
      );
    }

    // Increment held count atomically
    await tx.tripSchedule.update({
      where: { id: schedule.id },
      data: {
        heldCount: {
          increment: totalSeats,
        },
      },
    });

    // 6. Handle Deposit vs Full Payment
    const discountAmount = 0;
    const totalAmount = subtotalAmount - discountAmount;
    const isDeposit = Boolean(options?.isDeposit);
    let depositAmount = 0;
    let settlementDueDate: Date | null = null;

    // Parse trip DP configuration
    const dpConfig = parseTripDepositConfig(trip.termsAndConditions);

    if (isDeposit) {
      // DP requires departure to be more than 7 days away so settlement date is valid
      const depDate = new Date(schedule.departureDate);
      const minDepositCutoff = new Date(depDate.getTime() - 7 * 24 * 60 * 60 * 1000);
      if (now.getTime() >= minDepositCutoff.getTime()) {
        throw new Error(
          "Pembayaran uang muka (DP) hanya tersedia untuk keberangkatan lebih dari 7 hari ke depan. Silakan pilih pembayaran penuh."
        );
      }

      // Calculate DP dynamically
      if (dpConfig.type === "PERCENTAGE") {
        depositAmount = Math.round(totalAmount * (dpConfig.value / 100));
      } else {
        // FIXED nominal per booking (regardless of participant count)
        depositAmount = Math.round(dpConfig.value);
      }

      if (depositAmount <= 0) {
        throw new Error("Nominal uang muka (DP) harus lebih dari Rp0.");
      }

      if (depositAmount > totalAmount) {
        throw new Error(
          `Nominal DP (Rp${depositAmount.toLocaleString("id-ID")}) tidak boleh melebihi total biaya pemesanan (Rp${totalAmount.toLocaleString("id-ID")}). Silakan gunakan pembayaran penuh.`
        );
      }

      // Settlement due 7 days before departure
      settlementDueDate = minDepositCutoff;
    }

    // Snapshot DP configuration on booking
    const depositSnapshot: BookingDepositSnapshot = {
      type: dpConfig.type,
      value: dpConfig.value,
      scope: "PER_BOOKING",
      totalAmount,
      depositAmount: isDeposit ? depositAmount : 0,
      remainingBalance: isDeposit ? totalAmount - depositAmount : 0,
      calculatedAt: now.toISOString(),
    };

    // 7. Snapshots & Expiration
    const defaultCancellationPolicy =
      "Pembatalan sebelum H-10 pengembalian dana 100%, pada atau setelah H-10 pengembalian dana 50% (khusus pembayaran penuh). Uang muka (DP) tidak dapat dikembalikan.";

    const orderNumber = generateTripOrderNumber();
    // 60 minutes payment window (or 24h if waiting admin review)
    const reservationExpiresAt = new Date(
      now.getTime() + (approvalStatus === "PENDING" ? 24 : 1) * 60 * 60 * 1000
    );

    // 8. Create TripBooking
    const booking = await tx.tripBooking.create({
      data: {
        orderNumber,
        buyerId,
        tripId: trip.id,
        scheduleId: schedule.id,

        // Snapshots
        tripTitleSnapshot: trip.title,
        departureDateSnapshot: schedule.departureDate,
        returnDateSnapshot: schedule.returnDate,
        meetingPointSnapshot: `${trip.meetingPointName} — ${trip.meetingPointAddress}`,
        cancellationPolicySnapshot:
          trip.cancellationPolicy || defaultCancellationPolicy,
        termsSnapshot: formatBookingTermsWithSnapshot(
          trip.termsAndConditions || "",
          depositSnapshot
        ),

        totalParticipants,
        totalSeats,
        subtotalAmount: new Prisma.Decimal(subtotalAmount),
        discountAmount: new Prisma.Decimal(discountAmount),
        totalAmount: new Prisma.Decimal(totalAmount),
        paidAmount: new Prisma.Decimal(0),

        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        approvalStatus,

        isLastMinute,
        approvalExpiresAt,

        seatsHeld: totalSeats,
        reservationExpiresAt,

        isDeposit,
        depositAmount: new Prisma.Decimal(depositAmount),
        settlementDueDate,

        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        specialRequests: input.specialRequests || null,

        items: {
          create: validatedItems.map((item) => ({
            schedulePackageId: item.schedulePackageId,
            tierId: item.tierId,
            tierNameSnapshot: item.tierNameSnapshot,
            pricingTypeSnapshot: item.pricingTypeSnapshot,
            unitPriceSnapshot: new Prisma.Decimal(item.unitPriceSnapshot),
            quantity: item.quantity,
            seatCount: item.seatCount,
            subtotal: new Prisma.Decimal(item.subtotal),
            participantDetails: item.participantDetails,
          })),
        },
      },
      include: {
        items: true,
        trip: {
          select: {
            id: true,
            title: true,
            slug: true,
            coverImage: true,
          },
        },
        schedule: true,
      },
    });

    return booking;
  });
}

// =============================================================================
// 2. Confirm Payment & Move Held Seats to Booked Seats
// =============================================================================

export interface ConfirmPaymentOptions {
  midtransOrderId: string;
  midtransTransactionId?: string;
  grossAmount: number;
  paymentMethod?: string;
  paidAt?: Date;
  rawWebhook?: Prisma.InputJsonValue;
}

export async function confirmTripPayment(options: ConfirmPaymentOptions) {
  return await prisma.$transaction(async (tx) => {
    // 1. Kunci baris payment spesifik (pessimistic row lock) untuk serialisasi webhook berulang
    const lockedPayments = await tx.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT id, status FROM "TripPayment" WHERE "midtransOrderId" = ${options.midtransOrderId} FOR UPDATE;
    `;

    if (!lockedPayments || lockedPayments.length === 0) {
      throw new Error(
        `Catatan pembayaran dengan Order ID ${options.midtransOrderId} tidak ditemukan`
      );
    }

    // Jika transaksi sudah SUCCESS, hentikan seketika (idempoten & no balance change)
    if (lockedPayments[0].status === "SUCCESS") {
      const existingSuccessPayment = await tx.tripPayment.findUnique({
        where: { id: lockedPayments[0].id },
        include: {
          booking: {
            include: { schedule: true },
          },
        },
      });
      return {
        payment: existingSuccessPayment!,
        booking: existingSuccessPayment!.booking,
        alreadyProcessed: true,
      };
    }

    // Ambil record payment lengkap beserta relasi booking dan schedule
    const payment = await tx.tripPayment.findUnique({
      where: { id: lockedPayments[0].id },
      include: {
        booking: {
          include: {
            schedule: true,
          },
        },
      },
    });

    if (!payment) {
      throw new Error(
        `Catatan pembayaran dengan Order ID ${options.midtransOrderId} tidak ditemukan`
      );
    }

    // Verify gross_amount matches the recorded payment amount with safe monetary representation
    const expectedAmount = Number(payment.amount);
    const receivedAmount = Number(options.grossAmount);

    // Representasi uang aman: normalisasi ke integer sen (cents) untuk menghindari kelemahan floating-point IEEE 754
    const centsReceived = Math.round(receivedAmount * 100);
    const centsExpected = Math.round(expectedAmount * 100);
    const amountDiff = Math.abs(receivedAmount - expectedAmount);

    if (
      !Number.isFinite(expectedAmount) ||
      !Number.isFinite(receivedAmount) ||
      centsReceived !== centsExpected ||
      amountDiff >= 0.001
    ) {
      throw new Error(
        `Nominal pembayaran tidak sesuai tagihan. Diharapkan: Rp${expectedAmount}, diterima: Rp${receivedAmount}`
      );
    }

    const now = options.paidAt ?? new Date();

    // 2. Atomic conditional update: pastikan hanya SATU proses yang berhasil mengubah status ke SUCCESS
    const claimCount = await tx.$executeRaw`
      UPDATE "TripPayment"
      SET status = 'SUCCESS',
          "paidAt" = ${now},
          "midtransTransactionId" = COALESCE(${options.midtransTransactionId ?? null}, "midtransTransactionId"),
          "paymentMethod" = COALESCE(${options.paymentMethod ?? null}, "paymentMethod"),
          "rawWebhook" = ${options.rawWebhook ? JSON.stringify(options.rawWebhook) : null}::jsonb
      WHERE id = ${payment.id} AND status != 'SUCCESS';
    `;

    if (claimCount === 0) {
      // Proses paralel lain sudah berhasil mengklaim dan memproses pembayaran ini
      const refreshedPayment = await tx.tripPayment.findUnique({ where: { id: payment.id } });
      return { payment: refreshedPayment!, alreadyProcessed: true };
    }

    // 3. Row-lock pada TripBooking untuk serialisasi kalkulasi saldo booking dan overpayment
    await tx.$queryRaw`
      SELECT id FROM "TripBooking" WHERE id = ${payment.bookingId} FOR UPDATE;
    `;

    // Ambil state booking terbaru yang sudah terkunci
    const booking = (await tx.tripBooking.findUnique({
      where: { id: payment.bookingId },
      include: { schedule: true },
    }))!;

    const schedule = booking.schedule;

    // Special handling for inactive bookings (EXPIRED or CANCELLED)
    if (booking.status === "EXPIRED" || booking.status === "CANCELLED") {
      const updatedPayment = (await tx.tripPayment.findUnique({ where: { id: payment.id } }))!;

      const newPaidAmount = Number(booking.paidAmount) + options.grossAmount;
      const isFullyPaid = newPaidAmount >= Number(booking.totalAmount);
      const newPaymentStatus = isFullyPaid ? "FULLY_PAID" : "PARTIALLY_PAID";

      const updatedBooking = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          paidAmount: new Prisma.Decimal(newPaidAmount),
          paymentStatus: newPaymentStatus,
        },
      });

      const refundReason = `Pembayaran Rp${receivedAmount} diterima setelah pemesanan ${
        booking.status === "EXPIRED" ? "kedaluwarsa" : "dibatalkan"
      }. Kursi tidak dialokasikan untuk mencegah overbooking. Memerlukan tindak lanjut admin untuk alokasi ulang atau refund.`;

      const existingRefund = await tx.tripRefund.findFirst({
        where: { paymentId: payment.id },
      });

      let createdRefund = existingRefund;
      if (!existingRefund) {
        try {
          createdRefund = await tx.tripRefund.create({
            data: {
              bookingId: booking.id,
              paymentId: payment.id,
              requestedAmount: new Prisma.Decimal(options.grossAmount),
              status: "REQUESTED",
              reason: refundReason,
              adminNotes: `Notifikasi pembayaran masuk pada ${now.toISOString()} untuk pemesanan berstatus ${booking.status}.`,
              requestedById: booking.buyerId,
              requestedAt: now,
            },
          });
        } catch (refundErr) {
          console.error("[confirmTripPayment] Gagal mencatat TripRefund (inactive booking):", refundErr);
        }
      }

      return {
        payment: updatedPayment,
        booking: updatedBooking,
        refund: createdRefund,
        alreadyProcessed: false,
        requiresAdminAttention: true,
        message: refundReason,
      };
    }

    // 4. Check for Overpayment / Duplicate payment when booking is already fully paid
    const currentPaid = Number(booking.paidAmount);
    const totalAmount = Number(booking.totalAmount);
    const incomingGross = options.grossAmount;
    const isAlreadyFullyPaid = booking.paymentStatus === "FULLY_PAID" || currentPaid >= totalAmount;
    const potentialTotalPaid = currentPaid + incomingGross;
    const isOverpaid = potentialTotalPaid > totalAmount;

    const updatedPayment = (await tx.tripPayment.findUnique({ where: { id: payment.id } }))!;

    if (isAlreadyFullyPaid || isOverpaid) {
      // Tentukan kelebihan nominal (overpaidAmount)
      const overpaidAmount = isAlreadyFullyPaid
        ? incomingGross
        : potentialTotalPaid - totalAmount;

      // Pastikan paidAmount booking tidak melebihi totalAmount (dibatasi maksimal 100%)
      const cappedPaidAmount = Math.min(potentialTotalPaid, totalAmount);

      const updatedBooking = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          status: "CONFIRMED",
          paymentStatus: "FULLY_PAID",
          paidAmount: new Prisma.Decimal(cappedPaidAmount),
          seatsHeld: 0,
        },
      });

      // Buat tiket refund otomatis untuk ditinjau oleh admin
      const refundReason = `Kelebihan pembayaran (overpayment / duplicate transaction) sebesar Rp${overpaidAmount.toLocaleString("id-ID")} terdeteksi pada pesanan #${booking.orderNumber}. Tagihan sebesar Rp${totalAmount.toLocaleString("id-ID")} telah lunas. Memerlukan peninjauan admin untuk proses refund.`;

      const existingRefund = await tx.tripRefund.findFirst({
        where: { paymentId: payment.id },
      });

      let createdRefund = existingRefund;
      if (!existingRefund) {
        try {
          createdRefund = await tx.tripRefund.create({
            data: {
              bookingId: booking.id,
              paymentId: payment.id,
              requestedAmount: new Prisma.Decimal(overpaidAmount),
              status: "REQUESTED",
              reason: refundReason,
              adminNotes: `Notifikasi pembayaran diterima pada ${now.toISOString()} untuk pesanan yang sudah berstatus FULLY_PAID. Order ID: ${options.midtransOrderId}.`,
              requestedById: booking.buyerId,
              requestedAt: now,
            },
          });
        } catch (refundErr) {
          console.error("[confirmTripPayment] Gagal mencatat TripRefund (overpayment):", refundErr);
        }
      }

      return {
        payment: updatedPayment,
        booking: updatedBooking,
        refund: createdRefund,
        alreadyProcessed: false,
        requiresAdminAttention: true,
        message: refundReason,
      };
    }

    // 5. Normal Payment Confirmation
    const newPaidAmount = Number(booking.paidAmount) + options.grossAmount;
    const isFullyPaid = newPaidAmount >= Number(booking.totalAmount);
    const newPaymentStatus = isFullyPaid ? "FULLY_PAID" : "PARTIALLY_PAID";

    // Transfer held seats to booked seats (only on initial payment confirmation)
    const seatsToTransfer = booking.seatsHeld;

    if (seatsToTransfer > 0) {
      await tx.tripSchedule.update({
        where: { id: schedule.id },
        data: {
          heldCount: {
            decrement: seatsToTransfer,
          },
          bookedCount: {
            increment: seatsToTransfer,
          },
        },
      });
    }

    const updatedBooking = await tx.tripBooking.update({
      where: { id: booking.id },
      data: {
        status: "CONFIRMED",
        paymentStatus: newPaymentStatus,
        paidAmount: new Prisma.Decimal(newPaidAmount),
        seatsHeld: 0,
      },
    });

    // 4. Auto close schedule if max quota reached
    const refreshedSchedule = await tx.tripSchedule.findUnique({
      where: { id: schedule.id },
    });

    if (
      refreshedSchedule &&
      refreshedSchedule.bookedCount >= refreshedSchedule.maxQuota
    ) {
      await tx.tripSchedule.update({
        where: { id: schedule.id },
        data: { status: "CLOSED" },
      });
    }

    return {
      payment: updatedPayment,
      booking: updatedBooking,
      alreadyProcessed: false,
    };
  });
}

export const MIDTRANS_RECON_GRACE_PERIOD_SECONDS = 60;

export interface ReconcilePaymentResult {
  reconciled: boolean;
  status: "SUCCESS" | "PENDING" | "EXPIRED" | "FAILED" | "CANCELLED" | "UNCERTAIN";
  payment?: any;
  booking?: any;
  alreadyProcessed?: boolean;
  message?: string;
  canRetry?: boolean;
}

export interface ReconcileTripPaymentOptions {
  maxAttempts?: number;
  currentAttempt?: number;
}

/**
 * Rekonsiliasi status transaksi TripPayment dengan Midtrans Status API.
 * Menangani status pending, settlement/capture, expire, cancel/deny, dan 404 (not found)
 * secara aman dan idempoten dengan grace period dan validasi integritas ketat.
 */
export async function reconcileTripPayment(
  midtransOrderId: string,
  options?: ReconcileTripPaymentOptions
): Promise<ReconcilePaymentResult> {
  const currentAttempt = options?.currentAttempt ?? 1;
  const maxAttempts = options?.maxAttempts ?? 2;

  // Guard: Batasi jumlah upaya rekonsiliasi agar tidak ada rekursi tanpa batas
  if (currentAttempt > maxAttempts) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      canRetry: false,
      message: `Batas percobaan rekonsiliasi (${maxAttempts}x) tercapai tanpa kepastian status`,
    };
  }

  const payment = await prisma.tripPayment.findUnique({
    where: { midtransOrderId },
    include: { booking: true },
  });

  if (!payment) {
    return {
      reconciled: false,
      status: "FAILED",
      canRetry: true,
      message: `Data pembayaran ${midtransOrderId} tidak ditemukan di database`,
    };
  }

  // Jika status lokal sudah SUCCESS, tidak perlu cek ulang (immutable)
  if (payment.status === "SUCCESS") {
    return {
      reconciled: true,
      status: "SUCCESS",
      payment,
      booking: payment.booking,
      alreadyProcessed: true,
      message: "Pembayaran telah terkonfirmasi sukses",
    };
  }

  // Panggil Status API Midtrans dengan retry backoff terkontrol
  const statusCheck = await checkMidtransStatus(midtransOrderId, { retries: 1, retryDelayMs: 1000 });

  // 1. Gateway mengalami error jaringan atau 5xx (Status Tidak Pasti / UNCERTAIN)
  if (statusCheck.isUncertain) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Status transaksi belum dapat dipastikan dari gateway: ${
        statusCheck.error || "Network error"
      }. Transaksi tetap dipertahankan sebagai PENDING untuk verifikasi lanjutan.`,
    };
  }

  // 2. Gateway mengembalikan HTTP 404 (Transaksi Belum / Tidak Ada di Gateway)
  if (!statusCheck.isFound && statusCheck.statusCode === "404") {
    const createdAtMs = new Date(payment.createdAt).getTime();
    const ageInSeconds = (Date.now() - createdAtMs) / 1000;

    // Grace Period: Jika usia transaksi < 60 detik, transaksi mungkin masih in-flight di gateway/switch bank
    if (ageInSeconds < MIDTRANS_RECON_GRACE_PERIOD_SECONDS) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Transaksi belum ditemukan di gateway (dalam grace period ${MIDTRANS_RECON_GRACE_PERIOD_SECONDS}s, usia: ${Math.round(
          ageInSeconds
        )}s). Transaksi mungkin masih dalam proses gateway. Tetap dipertahankan sebagai PENDING.`,
      };
    }

    // Usia transaksi >= 60 detik. Untuk memastikan transaksi tidak muncul terlambat di gateway,
    // lakukan pembatalan aktif (active cancel) ke gateway sebelum menandai transaksi FAILED.
    try {
      const cancelRes = await cancelMidtransTransaction(payment.midtransOrderId);

      // Skenario A: Pembatalan 412 yang mengindikasikan sudah dibayar / settled
      if (
        cancelRes.isAlreadyPaid ||
        cancelRes.gatewayStatus === "settlement" ||
        cancelRes.gatewayStatus === "capture"
      ) {
        console.warn(
          `[reconcileTripPayment] Order 404 ternyata SUDAH DIBAYAR di gateway (cancel isAlreadyPaid): ${payment.midtransOrderId}`
        );
        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          message:
            "Transaksi terdeteksi telah dibayar di gateway saat mencoba pembatalan. Status dipertahankan untuk verifikasi pembayaran.",
        };
      }

      // Skenario B: Status masih pending di gateway (belum terbukti dibatalkan)
      if (cancelRes.gatewayStatus === "pending") {
        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          message:
            "Transaksi masih aktif (pending) di gateway dan belum berhasil dibatalkan. Status transaksi tetap PENDING.",
        };
      }

      // Skenario C: Pembatalan berhasil (HTTP 200, atau 412 sudah cancel/expire)
      if (
        cancelRes.success &&
        (cancelRes.statusCode === "200" ||
          cancelRes.gatewayStatus === "cancel" ||
          cancelRes.gatewayStatus === "expire" ||
          cancelRes.isAlreadyCancelled ||
          cancelRes.isAlreadyExpired)
      ) {
        await prisma.tripPayment.updateMany({
          where: { id: payment.id, status: { not: "SUCCESS" } },
          data: { status: "FAILED" },
        });
        const refreshed = await prisma.tripPayment.findUnique({ where: { id: payment.id } });
        return {
          reconciled: true,
          status: "FAILED",
          payment: refreshed || payment,
          canRetry: true,
          message:
            "Transaksi telah dibatalkan di gateway Midtrans setelah tidak ditemukan pada grace period dan ditandai gagal",
        };
      }

      // Skenario C: Pembatalan 404: Konfirmasi status sekali lagi sebelum menandai FAILED
      if (cancelRes.statusCode === "404" || cancelRes.gatewayStatus === "not_found") {
        const doubleCheck = await checkMidtransStatus(payment.midtransOrderId, { retries: 0 });
        if (doubleCheck.isFound && doubleCheck.data) {
          console.log(
            `[reconcileTripPayment] Transaksi ditemukan pada konfirmasi ulang status: ${payment.midtransOrderId}`
          );
          if (currentAttempt < maxAttempts) {
            return reconcileTripPayment(payment.midtransOrderId, {
              maxAttempts,
              currentAttempt: currentAttempt + 1,
            });
          }
          return {
            reconciled: false,
            status: "UNCERTAIN",
            payment,
            canRetry: false,
            message:
              "Transaksi ditemukan di gateway pada konfirmasi ulang tetapi batas percobaan rekonsiliasi telah tercapai",
          };
        }

        if (doubleCheck.statusCode === "404") {
          await prisma.tripPayment.updateMany({
            where: { id: payment.id, status: { not: "SUCCESS" } },
            data: { status: "FAILED" },
          });
          const refreshed = await prisma.tripPayment.findUnique({ where: { id: payment.id } });
          return {
            reconciled: true,
            status: "FAILED",
            payment: refreshed || payment,
            canRetry: true,
            message:
              "Transaksi telah diverifikasi ganda (404 status & 404 cancel) tidak ada di gateway Midtrans dan ditandai gagal",
          };
        }

        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          message: `Konfirmasi ulang status menghasilkan ketidakpastian: ${doubleCheck.error || "Unknown"}. Status transaksi tetap UNCERTAIN.`,
        };
      }

      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Status pembatalan gateway tidak dapat dipastikan (${cancelRes.statusCode}: ${cancelRes.statusMessage}). Status transaksi tetap UNCERTAIN.`,
      };
    } catch (cancelErr) {
      console.warn(
        `[reconcileTripPayment] Gagal menghubungi endpoint pembatalan gateway:`,
        cancelErr instanceof Error ? cancelErr.message : String(cancelErr)
      );
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Koneksi ke gateway gagal saat memverifikasi pembatalan transaksi: ${
          cancelErr instanceof Error ? cancelErr.message : "Network error"
        }. Status transaksi tetap UNCERTAIN.`,
      };
    }
  }

  // 3. Gateway mengembalikan status transaksi aktif (isFound: true)
  const data = statusCheck.data;
  if (!data) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: "Data transaksi dari gateway kosong",
    };
  }

  const txStatus = (statusCheck.transactionStatus || data.transaction_status || "").toLowerCase();
  const fraudStatus = (data.fraud_status || "").toLowerCase();

  // ─── VALIDASI INTEGRITAS DATA GATEWAY (DEFENSE-IN-DEPTH) ──────────────────
  // A. Validasi order_id
  if (!data.order_id || String(data.order_id).trim() !== String(payment.midtransOrderId).trim()) {
    console.warn(`[reconcileTripPayment] Order ID mismatch: gateway='${data.order_id}', lokal='${payment.midtransOrderId}'`);
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Validasi gagal: order_id gateway (${data.order_id}) tidak cocok dengan lokal (${payment.midtransOrderId})`,
    };
  }

  // A2. Validasi transaction_id jika sebelumnya sudah tercatat di payment lokal
  if (
    payment.midtransTransactionId &&
    data.transaction_id &&
    String(payment.midtransTransactionId).trim() !== String(data.transaction_id).trim()
  ) {
    console.warn(
      `[reconcileTripPayment] Transaction ID mismatch: gateway='${data.transaction_id}', lokal='${payment.midtransTransactionId}'`
    );
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Validasi gagal: transaction_id gateway (${data.transaction_id}) tidak cocok dengan lokal (${payment.midtransTransactionId})`,
    };
  }

  // B. Validasi gross_amount eksak (tanpa Math.round)
  const rawGross = (data as any).gross_amount;
  if (
    rawGross === undefined ||
    rawGross === null ||
    (typeof rawGross === "string" && rawGross.trim() === "")
  ) {
    console.warn(`[reconcileTripPayment] Gross amount kosong untuk order: ${payment.midtransOrderId}`);
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: "Validasi gagal: gross_amount kosong atau tidak disediakan oleh gateway",
    };
  }

  const receivedAmount = Number(rawGross);
  const expectedAmount = Number(payment.amount);

  if (
    !Number.isFinite(receivedAmount) ||
    isNaN(receivedAmount) ||
    !Number.isFinite(expectedAmount) ||
    isNaN(expectedAmount)
  ) {
    console.warn(
      `[reconcileTripPayment] Gross amount tidak numerik: received=${receivedAmount}, expected=${expectedAmount}`
    );
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: "Validasi gagal: gross_amount atau nominal lokal tidak valid (NaN / Infinity)",
    };
  }

  // Representasi uang aman: normalisasi ke integer sen (cents) untuk menghindari kelemahan floating-point IEEE 754
  const centsReceived = Math.round(receivedAmount * 100);
  const centsExpected = Math.round(expectedAmount * 100);
  const amountDiff = Math.abs(receivedAmount - expectedAmount);

  if (centsReceived !== centsExpected || amountDiff >= 0.001) {
    console.warn(
      `[reconcileTripPayment] Nominal mismatch: gateway=${receivedAmount}, lokal=${expectedAmount}, diff=${amountDiff}`
    );
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Validasi gagal: nominal gateway (${receivedAmount}) tidak sesuai tagihan lokal (${expectedAmount})`,
    };
  }

  // C. Validasi currency (WAJIB ADA dan WAJIB IDR)
  const rawCurrency = (data as any).currency;
  const currency =
    typeof rawCurrency === "string"
      ? rawCurrency.trim().toUpperCase()
      : typeof rawCurrency === "number"
      ? String(rawCurrency).trim().toUpperCase()
      : "";

  if (!currency || currency !== "IDR") {
    console.warn(
      `[reconcileTripPayment] Validasi mata uang gagal: '${rawCurrency ?? "kosong"}', wajib IDR untuk order ${payment.midtransOrderId}`
    );
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Validasi gagal: mata uang gateway (${rawCurrency ?? "kosong"}) tidak valid atau bukan IDR`,
    };
  }

  // D. Validasi signature_key
  const hasSignatureKey = typeof data.signature_key === "string" && data.signature_key.trim().length > 0;

  // Jika response memiliki status settlement atau capture (yang berpotensi mengonfirmasi SUCCESS),
  // signature_key adalah WAJIB MUTLAK dari gateway Status API!
  if (txStatus === "settlement" || txStatus === "capture") {
    if (!hasSignatureKey) {
      console.warn(
        `[reconcileTripPayment] signature_key tidak tersedia pada respons ${txStatus} dari Status API untuk order ${payment.midtransOrderId}`
      );
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Validasi gagal: signature_key wajib ada pada konfirmasi ${txStatus} dari Status API`,
      };
    }
  }

  // Jika signature_key disediakan, verifikasi integritas cryptographic hash SHA512
  if (hasSignatureKey) {
    const isValidSignature = verifyMidtransSignature({
      order_id: data.order_id,
      status_code: data.status_code || statusCheck.statusCode || "200",
      gross_amount: String(data.gross_amount),
      signature_key: data.signature_key!.trim(),
    });

    if (!isValidSignature) {
      console.warn(
        `[reconcileTripPayment] Signature key Status API tidak valid untuk order: ${payment.midtransOrderId}`
      );
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: "Validasi gagal: signature_key dari Status API tidak valid",
      };
    }
  }

  // ─── PEMROSESAN STATUS TRANSAKSI ─────────────────────────────────────────
  // Kasus A: Settlement atau Capture
  if (txStatus === "settlement" || txStatus === "capture") {
    // Untuk transaksi capture kartu kredit, evaluasi fraud_status
    if (txStatus === "capture") {
      if (fraudStatus === "challenge") {
        return {
          reconciled: true,
          status: "PENDING",
          payment,
          canRetry: false,
          message: "Transaksi kartu kredit berstatus challenge dan menunggu peninjauan manual",
        };
      }
      if (fraudStatus === "deny") {
        await prisma.tripPayment.updateMany({
          where: { id: payment.id, status: { not: "SUCCESS" } },
          data: { status: "FAILED" },
        });
        const refreshed = await prisma.tripPayment.findUnique({ where: { id: payment.id } });
        return {
          reconciled: true,
          status: "FAILED",
          payment: refreshed || payment,
          canRetry: true,
          message: "Transaksi kartu kredit ditolak oleh sistem fraud (deny)",
        };
      }
      if (fraudStatus !== "accept") {
        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          message: `Status fraud tidak dikenal untuk capture: ${fraudStatus}`,
        };
      }
    }

    // Untuk settlement: jika ada fraud_status, tolak jika challenge atau deny
    if (txStatus === "settlement" && (fraudStatus === "challenge" || fraudStatus === "deny")) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Transaksi settlement ditandai ${fraudStatus} oleh sistem fraud`,
      };
    }

    // Konfirmasi pembayaran berhasil via confirmTripPayment (idempoten & row-lock aman)
    const confirmRes = await confirmTripPayment({
      midtransOrderId,
      midtransTransactionId: data.transaction_id,
      grossAmount: receivedAmount,
      paymentMethod: data.payment_type || payment.paymentMethod || undefined,
      rawWebhook: (data as unknown) as Prisma.InputJsonValue,
    });

    return {
      reconciled: true,
      status: "SUCCESS",
      payment: confirmRes.payment,
      booking: confirmRes.booking,
      alreadyProcessed: confirmRes.alreadyProcessed,
      message: "Pembayaran berhasil direkonsiliasi menjadi sukses",
    };
  }

  // Kasus B: Pending -> Masih menunggu pembayaran
  if (txStatus === "pending") {
    const va = data.va_numbers?.[0];
    const resolvedVa = va?.va_number || data.permata_va_number || payment.vaNumber || null;
    const resolvedBank = va?.bank || payment.bank || null;
    const resolvedBillKey = data.bill_key || payment.billKey || null;
    const resolvedBillerCode = data.bill_code || payment.billerCode || null;
    const resolvedTxId = data.transaction_id || payment.midtransTransactionId || null;

    await prisma.tripPayment.updateMany({
      where: { id: payment.id, status: { not: "SUCCESS" } },
      data: {
        status: "PENDING",
        midtransTransactionId: resolvedTxId,
        vaNumber: resolvedVa,
        bank: resolvedBank,
        billKey: resolvedBillKey,
        billerCode: resolvedBillerCode,
        paymentInstructions: ((data || payment.paymentInstructions) as unknown) as Prisma.InputJsonValue,
      },
    });

    const refreshed = await prisma.tripPayment.findUnique({ where: { id: payment.id } });
    return {
      reconciled: true,
      status: "PENDING",
      payment: refreshed || payment,
      canRetry: false,
      message: "Transaksi aktif dan menunggu pembayaran di gateway",
    };
  }

  // Kasus C: Expire -> Kedaluwarsa
  if (txStatus === "expire") {
    await prisma.tripPayment.updateMany({
      where: { id: payment.id, status: { not: "SUCCESS" } },
      data: {
        status: "EXPIRED",
        midtransTransactionId: data.transaction_id || payment.midtransTransactionId,
      },
    });
    const refreshed = await prisma.tripPayment.findUnique({ where: { id: payment.id } });
    return {
      reconciled: true,
      status: "EXPIRED",
      payment: refreshed || payment,
      canRetry: true,
      message: "Transaksi telah kedaluwarsa di gateway",
    };
  }

  // Kasus D: Cancel atau Deny -> Dibatalkan / ditolak
  if (txStatus === "cancel" || txStatus === "deny") {
    const newStatus = txStatus === "cancel" ? "CANCELLED" : "FAILED";
    await prisma.tripPayment.updateMany({
      where: { id: payment.id, status: { not: "SUCCESS" } },
      data: {
        status: newStatus,
        midtransTransactionId: data.transaction_id || payment.midtransTransactionId,
      },
    });
    const refreshed = await prisma.tripPayment.findUnique({ where: { id: payment.id } });
    return {
      reconciled: true,
      status: newStatus,
      payment: refreshed || payment,
      canRetry: true,
      message: `Transaksi berstatus ${newStatus} di gateway`,
    };
  }

  // Kasus default jika status tidak dikenal
  return {
    reconciled: false,
    status: "UNCERTAIN",
    payment,
    canRetry: false,
    message: `Status gateway tidak dikenal: ${txStatus}`,
  };
}

// =============================================================================
// 3. Booking Cancellation & Refund Policy Calculation
// =============================================================================

export interface CancelBookingOptions {
  bookingId: string;
  cancelledById: string;
  reason: string;
  isAdmin?: boolean;
}

export function getWibCalendarDayDiff(departureDate: Date, currentDate: Date): number {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const depParts = formatter.format(new Date(departureDate));
  const curParts = formatter.format(new Date(currentDate));

  const depUtc = Date.UTC(
    parseInt(depParts.slice(0, 4), 10),
    parseInt(depParts.slice(5, 7), 10) - 1,
    parseInt(depParts.slice(8, 10), 10)
  );
  const curUtc = Date.UTC(
    parseInt(curParts.slice(0, 4), 10),
    parseInt(curParts.slice(5, 7), 10) - 1,
    parseInt(curParts.slice(8, 10), 10)
  );

  return Math.round((depUtc - curUtc) / (1000 * 60 * 60 * 24));
}

export function calculateTripRefundAmount(
  booking: {
    isDeposit: boolean;
    depositAmount?: Prisma.Decimal | number;
    paidAmount: Prisma.Decimal | number;
    departureDateSnapshot: Date;
  },
  currentDate = new Date()
): {
  isEligible: boolean;
  refundPercentage: number;
  refundAmount: number;
  daysRemaining: number;
  explanation: string;
} {
  const diffDays = getWibCalendarDayDiff(
    booking.departureDateSnapshot,
    currentDate
  );
  const paid = Number(booking.paidAmount);

  if (paid <= 0) {
    return {
      isEligible: false,
      refundPercentage: 0,
      refundAmount: 0,
      daysRemaining: diffDays,
      explanation: "Belum ada pembayaran yang tercatat pada pesanan ini.",
    };
  }

  // Sudah lewat hari keberangkatan
  if (diffDays < 0) {
    return {
      isEligible: false,
      refundPercentage: 0,
      refundAmount: 0,
      daysRemaining: diffDays,
      explanation:
        "Jadwal keberangkatan telah berlalu. Tidak ada pengembalian dana.",
    };
  }

  // Pisahkan nominal DP (non-refundable) dan pembayaran tambahan (pelunasan)
  const deposit = booking.isDeposit
    ? Number(booking.depositAmount ?? paid)
    : 0;
  const refundableBase = Math.max(0, paid - deposit);

  // Jika pemesanan DP dan pembeli baru membayar DP (belum ada pembayaran melebihi DP)
  if (booking.isDeposit && refundableBase <= 0) {
    return {
      isEligible: false,
      refundPercentage: 0,
      refundAmount: 0,
      daysRemaining: diffDays,
      explanation:
        "Sesuai kebijakan pemesanan, pembayaran uang muka (DP) bersifat non-refundable (tidak dapat dikembalikan).",
    };
  }

  // Tentukan persentase refund untuk dana yang memenuhi syarat refund
  // Aturan Final Bisnis:
  // - Pembatalan sebelum H-10 (diffDays > 10): 100%
  // - Pembatalan tepat H-10 (diffDays == 10): 50%
  // - Pembatalan kurang dari H-10 (diffDays < 10): 50%
  // - Uang muka (DP) bersifat non-refundable (0%)
  const percentage = diffDays > 10 ? 100 : 50;

  // Untuk pemesanan DP yang sudah melunasi: refund dihitung dari porsi pelunasan (refundableBase)
  // Untuk pemesanan pembayaran penuh: refund dihitung dari total pembayaran (paid)
  const baseToRefund = booking.isDeposit ? refundableBase : paid;
  const calculatedRefund = Math.min(
    baseToRefund,
    Math.round(baseToRefund * (percentage / 100))
  );

  const explanation = booking.isDeposit
    ? `Pembatalan dilakukan ${diffDays} hari sebelum keberangkatan (${
        diffDays > 10 ? "sebelum H-10" : "tepat atau kurang dari H-10"
      }). Uang muka (DP Rp${deposit.toLocaleString(
        "id-ID"
      )}) bersifat non-refundable. Dana pelunasan (Rp${refundableBase.toLocaleString(
        "id-ID"
      )}) berhak atas pengembalian ${percentage}% (Rp${calculatedRefund.toLocaleString(
        "id-ID"
      )}).`
    : `Pembatalan dilakukan ${diffDays} hari sebelum keberangkatan (${
        diffDays > 10 ? "sebelum H-10" : "tepat atau kurang dari H-10"
      }). Memenuhi syarat pengembalian dana ${percentage}%.`;

  return {
    isEligible: calculatedRefund > 0,
    refundPercentage: percentage,
    refundAmount: calculatedRefund,
    daysRemaining: diffDays,
    explanation,
  };
}

export async function cancelTripBooking(options: CancelBookingOptions) {
  return await prisma.$transaction(async (tx) => {
    const booking = await tx.tripBooking.findUnique({
      where: { id: options.bookingId },
      include: {
        schedule: true,
      },
    });

    if (!booking) {
      throw new Error("Pemesanan trip tidak ditemukan");
    }

    if (booking.status === "CANCELLED") {
      throw new Error("Pemesanan ini sudah dibatalkan sebelumnya");
    }

    if (booking.status === "EXPIRED") {
      throw new Error("Pemesanan yang telah kedaluwarsa tidak dapat dibatalkan");
    }

    if (booking.status === "COMPLETED") {
      throw new Error("Pemesanan yang telah selesai tidak dapat dibatalkan");
    }

    const schedule = booking.schedule;
    const now = new Date();

    // Case 1: Booking is PENDING_PAYMENT
    if (booking.status === "PENDING_PAYMENT") {
      if (booking.seatsHeld > 0) {
        await tx.tripSchedule.update({
          where: { id: schedule.id },
          data: {
            heldCount: {
              decrement: booking.seatsHeld,
            },
          },
        });
      }

      const updated = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancellationReason: options.reason,
          cancelledAt: now,
          cancelledBy: options.cancelledById,
          seatsHeld: 0,
        },
      });

      return {
        booking: updated,
        refund: null,
        message: "Pemesanan dibatalkan. Kuota yang ditahan telah dilepaskan.",
      };
    }

    // Case 2: Booking is CONFIRMED (buyer paid)
    // Release booked seats
    await tx.tripSchedule.update({
      where: { id: schedule.id },
      data: {
        bookedCount: {
          decrement: booking.totalSeats,
        },
        // Reopen schedule if it was previously closed
        ...(schedule.status === "CLOSED" ? { status: "OPEN" } : {}),
      },
    });

    // Calculate refund based on snapshot policy
    const refundCalc = calculateTripRefundAmount(booking, now);

    let createdRefund = null;
    if (refundCalc.refundAmount > 0) {
      createdRefund = await tx.tripRefund.create({
        data: {
          bookingId: booking.id,
          requestedAmount: new Prisma.Decimal(refundCalc.refundAmount),
          status: "REQUESTED",
          reason: options.reason,
          adminNotes: refundCalc.explanation,
          requestedById: options.cancelledById,
          requestedAt: now,
        },
      });
    }

    const updated = await tx.tripBooking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancellationReason: options.reason,
        cancelledAt: now,
        cancelledBy: options.cancelledById,
      },
    });

    return {
      booking: updated,
      refund: createdRefund,
      refundCalculation: refundCalc,
      message: `Pemesanan berhasil dibatalkan. ${refundCalc.explanation}`,
    };
  });
}

// =============================================================================
// 4. Admin Last-Minute Approval Workflow
// =============================================================================

export async function reviewLastMinuteBooking(
  adminId: string,
  input: TripBookingApprovalInput
) {
  return await prisma.$transaction(async (tx) => {
    const booking = await tx.tripBooking.findUnique({
      where: { id: input.bookingId },
      include: {
        schedule: true,
      },
    });

    if (!booking) {
      throw new Error("Pemesanan tidak ditemukan");
    }

    if (booking.approvalStatus !== "PENDING") {
      throw new Error(
        `Pemesanan ini tidak memerlukan persetujuan atau status persetujuan sudah: ${booking.approvalStatus}`
      );
    }

    const now = new Date();

    if (input.action === "APPROVED") {
      // Approve booking, allow buyer to proceed to payment
      const updated = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          approvalStatus: "APPROVED",
          approvedAt: now,
          approvedById: adminId,
          // Give buyer 1 hour from approval time to complete payment
          reservationExpiresAt: new Date(now.getTime() + 60 * 60 * 1000),
        },
      });

      return {
        booking: updated,
        message: "Pemesanan disetujui. Pembeli sekarang dapat melanjutkan pembayaran.",
      };
    } else {
      // REJECTED: release held quota immediately
      if (booking.seatsHeld > 0) {
        await tx.tripSchedule.update({
          where: { id: booking.scheduleId },
          data: {
            heldCount: {
              decrement: booking.seatsHeld,
            },
          },
        });
      }

      const updated = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          approvalStatus: "REJECTED",
          status: "CANCELLED",
          rejectionReason: input.rejectionReason || "Ditolak oleh admin",
          cancelledAt: now,
          cancelledBy: adminId,
          seatsHeld: 0,
        },
      });

      return {
        booking: updated,
        message: "Pemesanan ditolak dan kuota telah dilepaskan kembali.",
      };
    }
  });
}

// =============================================================================
// 5. Cleanup Expired Pending Reservations
// =============================================================================

export async function cleanupExpiredPendingReservations() {
  const now = new Date();

  // Find all expired pending bookings that still hold seats
  const expiredBookings = await prisma.tripBooking.findMany({
    where: {
      status: "PENDING_PAYMENT",
      reservationExpiresAt: {
        lt: now,
      },
      seatsHeld: {
        gt: 0,
      },
    },
    select: {
      id: true,
      scheduleId: true,
      seatsHeld: true,
      orderNumber: true,
    },
  });

  let releasedCount = 0;

  for (const b of expiredBookings) {
    try {
      await prisma.$transaction(async (tx) => {
        // Re-read booking within transaction to ensure idempotency and prevent double decrements
        const currentBooking = await tx.tripBooking.findUnique({
          where: { id: b.id },
          select: { id: true, status: true, seatsHeld: true },
        });

        if (
          !currentBooking ||
          currentBooking.status !== "PENDING_PAYMENT" ||
          currentBooking.seatsHeld <= 0
        ) {
          return;
        }

        const seatsToRelease = currentBooking.seatsHeld;

        await tx.tripSchedule.update({
          where: { id: b.scheduleId },
          data: {
            heldCount: {
              decrement: seatsToRelease,
            },
          },
        });

        await tx.tripBooking.update({
          where: { id: b.id },
          data: {
            status: "EXPIRED",
            seatsHeld: 0,
          },
        });

        // Expire any pending payment records for this booking
        await tx.tripPayment.updateMany({
          where: {
            bookingId: b.id,
            status: "PENDING",
          },
          data: {
            status: "EXPIRED",
          },
        });
      });
      releasedCount++;
    } catch (err) {
      console.error(`Gagal merilis reservasi kedaluwarsa ${b.orderNumber}:`, err);
    }
  }

  return { expiredBookingsCount: expiredBookings.length, releasedCount };
}

// =============================================================================
// 6. Public Catalog: Fetch Published Trip Detail by Slug
// =============================================================================

export interface TripDetailImageItem {
  id: string;
  imageUrl: string;
  altText: string | null;
  caption: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export interface TripDetailItineraryItem {
  id: string;
  dayNumber: number;
  timeSlot: string | null;
  title: string;
  description: string | null;
  locationName: string | null;
  sortOrder: number;
}

export interface TripDetailTierItem {
  id: string;
  name: string;
  description: string | null;
  pricingType: "PER_PERSON" | "PER_GROUP";
  basePrice: number;
  minParticipants: number;
  maxParticipants: number | null;
  seatsPerUnit: number;
  facilities: string[];
  sortOrder: number;
}

export interface TripDetailSchedulePackageItem {
  schedulePackageId: string;
  packageTierId: string;
  tierName: string;
  pricingType: "PER_PERSON" | "PER_GROUP";
  effectivePrice: number;
  basePrice: number;
  priceOverride: number | null;
  minParticipants: number;
  maxParticipants: number | null;
  seatsPerUnit: number;
  facilities: string[];
}

export interface TripDetailScheduleItem {
  id: string;
  departureDate: string;
  returnDate: string | null;
  maxQuota: number;
  bookedCount: number;
  heldCount: number;
  availableSeats: number;
  bookingCutoffAt: string;
  isPastCutoff: boolean;
  allowLastMinute: boolean;
  requiresApprovalIfLastMinute: boolean;
  isBookable: boolean;
  notes: string | null;
  packages: TripDetailSchedulePackageItem[];
}

export interface TripDetailData {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  description: string;
  category: string;
  durationDays: number;
  durationNights: number;
  durationLabel: string;
  meetingPointName: string;
  meetingPointAddress: string;
  meetingPointLat: number | null;
  meetingPointLng: number | null;
  includes: string[];
  excludes: string[];
  highlights: string[];
  termsAndConditions: string | null;
  cancellationPolicy: string | null;
  depositConfig: TripDepositConfig;
  coverImage: string;
  rating: number;
  reviewCount: number;
  seoTitle: string | null;
  seoDescription: string | null;
  images: TripDetailImageItem[];
  itineraries: TripDetailItineraryItem[];
  packageTiers: TripDetailTierItem[];
  schedules: TripDetailScheduleItem[];
  createdAt: string;
}

export interface TripMetadataResult {
  id: string;
  title: string;
  slug: string;
  tagline: string | null;
  description: string;
  coverImage: string;
  seoTitle: string | null;
  seoDescription: string | null;
}

/**
 * Mengambil ringkasan metadata SEO paket wisata tanpa menyertakan jadwal
 * atau mengevaluasi tanggal runtime (new Date()). Aman untuk prerendering Next.js.
 */
export async function getPublishedTripMetadata(
  slug: string
): Promise<TripMetadataResult | null> {
  const normalizedSlug = slug?.trim();
  if (!normalizedSlug) return null;

  return prisma.trip.findFirst({
    where: {
      slug: normalizedSlug,
      status: "PUBLISHED",
    },
    select: {
      id: true,
      title: true,
      slug: true,
      tagline: true,
      description: true,
      coverImage: true,
      seoTitle: true,
      seoDescription: true,
    },
  });
}

export async function getPublishedTripBySlug(
  slug: string,
  options?: { incrementView?: boolean }
): Promise<TripDetailData | null> {
  const normalizedSlug = slug?.trim();
  if (!normalizedSlug) return null;

  const now = new Date();

  const trip = await prisma.trip.findUnique({
    where: { slug: normalizedSlug },
    include: {
      images: {
        orderBy: { sortOrder: "asc" },
      },
      itineraries: {
        orderBy: [{ dayNumber: "asc" }, { sortOrder: "asc" }],
      },
      packageTiers: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      },
      schedules: {
        where: {
          status: "OPEN",
          departureDate: { gte: now },
        },
        orderBy: { departureDate: "asc" },
        include: {
          schedulePackages: {
            where: {
              isAvailable: true,
              packageTier: { isActive: true },
            },
            include: {
              packageTier: {
                select: {
                  id: true,
                  name: true,
                  pricingType: true,
                  basePrice: true,
                  minParticipants: true,
                  maxParticipants: true,
                  seatsPerUnit: true,
                  facilities: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!trip || trip.status !== "PUBLISHED") {
    return null;
  }

  if (options?.incrementView !== false) {
    try {
      await prisma.trip.update({
        where: { id: trip.id },
        data: { viewCount: { increment: 1 } },
      });
    } catch (err) {
      console.error(`[TripService] Gagal memperbarui viewCount untuk ${trip.id}:`, err);
    }
  }

  const formattedSchedules: TripDetailScheduleItem[] = trip.schedules.map((s) => {
    const remainingQuota = Math.max(0, s.maxQuota - (s.bookedCount + s.heldCount));
    const cutoff = new Date(s.bookingCutoffAt);
    const isPastCutoff = now > cutoff;

    return {
      id: s.id,
      departureDate: s.departureDate.toISOString(),
      returnDate: s.returnDate ? s.returnDate.toISOString() : null,
      maxQuota: s.maxQuota,
      bookedCount: s.bookedCount,
      heldCount: s.heldCount,
      availableSeats: remainingQuota,
      bookingCutoffAt: s.bookingCutoffAt.toISOString(),
      isPastCutoff,
      allowLastMinute: s.allowLastMinute,
      requiresApprovalIfLastMinute: s.requiresApprovalIfLastMinute,
      isBookable: remainingQuota > 0 && (!isPastCutoff || s.allowLastMinute),
      notes: s.notes,
      packages: s.schedulePackages.map((sp) => ({
        schedulePackageId: sp.id,
        packageTierId: sp.packageTierId,
        tierName: sp.packageTier.name,
        pricingType: sp.packageTier.pricingType as "PER_PERSON" | "PER_GROUP",
        effectivePrice:
          sp.priceOverride !== null
            ? Number(sp.priceOverride)
            : Number(sp.packageTier.basePrice),
        basePrice: Number(sp.packageTier.basePrice),
        priceOverride: sp.priceOverride ? Number(sp.priceOverride) : null,
        minParticipants: sp.packageTier.minParticipants,
        maxParticipants: sp.packageTier.maxParticipants,
        seatsPerUnit: sp.packageTier.seatsPerUnit,
        facilities: sp.packageTier.facilities,
      })),
    };
  });

  const formattedTiers: TripDetailTierItem[] = trip.packageTiers.map((tier) => ({
    id: tier.id,
    name: tier.name,
    description: tier.description,
    pricingType: tier.pricingType as "PER_PERSON" | "PER_GROUP",
    basePrice: Number(tier.basePrice),
    minParticipants: tier.minParticipants,
    maxParticipants: tier.maxParticipants,
    seatsPerUnit: tier.seatsPerUnit,
    facilities: tier.facilities,
    sortOrder: tier.sortOrder,
  }));

  const formattedImages: TripDetailImageItem[] = trip.images.map((img) => ({
    id: img.id,
    imageUrl: img.imageUrl,
    altText: img.altText,
    caption: img.caption,
    sortOrder: img.sortOrder,
    isPrimary: img.isPrimary,
  }));

  const formattedItineraries: TripDetailItineraryItem[] = trip.itineraries.map((it) => ({
    id: it.id,
    dayNumber: it.dayNumber,
    timeSlot: it.timeSlot,
    title: it.title,
    description: it.description,
    locationName: it.locationName,
    sortOrder: it.sortOrder,
  }));

  return {
    id: trip.id,
    slug: trip.slug,
    title: trip.title,
    tagline: trip.tagline,
    description: trip.description,
    category: trip.category,
    durationDays: trip.durationDays,
    durationNights: trip.durationNights,
    durationLabel: trip.durationLabel,
    meetingPointName: trip.meetingPointName,
    meetingPointAddress: trip.meetingPointAddress,
    meetingPointLat: trip.meetingPointLat ? Number(trip.meetingPointLat) : null,
    meetingPointLng: trip.meetingPointLng ? Number(trip.meetingPointLng) : null,
    includes: trip.includes,
    excludes: trip.excludes,
    highlights: trip.highlights,
    termsAndConditions: stripDepositConfigTag(trip.termsAndConditions),
    cancellationPolicy: trip.cancellationPolicy,
    depositConfig: parseTripDepositConfig(trip.termsAndConditions),
    coverImage: trip.coverImage,
    rating: trip.rating,
    reviewCount: trip.reviewCount,
    seoTitle: trip.seoTitle,
    seoDescription: trip.seoDescription,
    images: formattedImages,
    itineraries: formattedItineraries,
    packageTiers: formattedTiers,
    schedules: formattedSchedules,
    createdAt: trip.createdAt.toISOString(),
  };
}
