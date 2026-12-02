import crypto from "crypto";
import { prisma } from "./prisma";
import { Prisma } from "@prisma/client";
import {
  checkMidtransStatus,
  verifyMidtransSignature,
  cancelMidtransTransaction,
  createMidtransCharge,
  parseChargeResponse,
  isValidQrisString,
  generateLocalQrDataUrl,
} from "./midtrans";
import type { NormalizedPaymentDetails } from "./midtrans";
import type {
  TripBookingCreateInput,
  TripBookingApprovalInput,
  TripRefundApproveInput,
  TripRefundRejectInput,
  TripRefundProcessInput,
  TripRefundBankAccountInput,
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
// Cutoff Booking H-2 (48 Jam Sebelum Keberangkatan)
// =============================================================================

export const CUTOFF_HOURS_BEFORE_DEPARTURE = 48;

/**
 * Menghitung batas waktu cutoff booking resmi (H-2 / 48 jam sebelum waktu keberangkatan)
 * Formula canonical: departureDate - 48 jam (dalam milidetik)
 */
export function calculateH2BookingCutoff(departureDate: Date | string | number): Date {
  const depTime = new Date(departureDate).getTime();
  if (isNaN(depTime)) {
    throw new Error("Tanggal keberangkatan tidak valid");
  }
  return new Date(depTime - CUTOFF_HOURS_BEFORE_DEPARTURE * 60 * 60 * 1000);
}

// =============================================================================
// 1. Create Booking & Atomic Quota Reservation (with SEC-06 Idempotency)
// =============================================================================

export interface CreateBookingOptions {
  isDeposit?: boolean;
  idempotencyKey?: string;
}

export const IDEMPOTENCY_TAG_PREFIX = "<!-- IDEMPOTENCY:";
export const IDEMPOTENCY_TAG_SUFFIX = " -->";

export interface IdempotencySnapshot {
  key: string;
  fingerprint: string;
  createdAt: string;
}

export function generateCheckoutFingerprint(payload: {
  tripId: string;
  scheduleId: string;
  items: Array<{ schedulePackageId: string; quantity: number }>;
  isDeposit?: boolean;
  customerEmail: string;
  customerPhone: string;
}): string {
  const canonicalItems = [...payload.items]
    .sort((a, b) => a.schedulePackageId.localeCompare(b.schedulePackageId))
    .map((item) => ({
      packageId: item.schedulePackageId,
      qty: item.quantity,
    }));

  const canonicalData = {
    tripId: payload.tripId,
    scheduleId: payload.scheduleId,
    items: canonicalItems,
    isDeposit: Boolean(payload.isDeposit),
    email: payload.customerEmail.trim().toLowerCase(),
    phone: payload.customerPhone.trim(),
  };

  return crypto
    .createHash("sha256")
    .update(JSON.stringify(canonicalData))
    .digest("hex");
}

export function parseBookingIdempotencySnapshot(
  termsSnapshot?: string | null
): IdempotencySnapshot | null {
  if (!termsSnapshot) return null;
  const startIdx = termsSnapshot.indexOf(IDEMPOTENCY_TAG_PREFIX);
  if (startIdx === -1) return null;
  const endIdx = termsSnapshot.indexOf(
    IDEMPOTENCY_TAG_SUFFIX,
    startIdx + IDEMPOTENCY_TAG_PREFIX.length
  );
  if (endIdx === -1) return null;
  try {
    const jsonStr = termsSnapshot.substring(
      startIdx + IDEMPOTENCY_TAG_PREFIX.length,
      endIdx
    );
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export async function createTripBooking(
  buyerId: string,
  input: TripBookingCreateInput,
  options?: CreateBookingOptions
) {
  const idempotencyKey = options?.idempotencyKey || input.idempotencyKey;
  const fingerprint = generateCheckoutFingerprint({
    tripId: input.tripId,
    scheduleId: input.scheduleId,
    items: input.items,
    isDeposit: options?.isDeposit ?? input.isDeposit,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
  });

  return await prisma.$transaction(async (tx) => {
    // 0. SEC-06: Idempotency Check & Advisory Lock
    if (idempotencyKey) {
      // Pessimistic advisory lock scoped to buyer and idempotency key in PostgreSQL
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'checkout:' + buyerId + ':' + idempotencyKey}));`;

      const existingBooking = await tx.tripBooking.findFirst({
        where: {
          buyerId,
          termsSnapshot: {
            contains: `${IDEMPOTENCY_TAG_PREFIX}{"key":"${idempotencyKey}"`,
          },
        },
        include: {
          schedule: true,
          items: true,
          payments: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (existingBooking) {
        const snapshot = parseBookingIdempotencySnapshot(existingBooking.termsSnapshot);
        if (snapshot && snapshot.fingerprint !== fingerprint) {
          throw new Error("Idempotency key telah digunakan untuk data pemesanan yang berbeda.");
        }

        if (existingBooking.status === "EXPIRED" || existingBooking.status === "CANCELLED") {
          throw new Error(
            `Pemesanan sebelumnya dengan referensi ini telah ${
              existingBooking.status === "EXPIRED" ? "kedaluwarsa" : "dibatalkan"
            }. Silakan lakukan pemesanan baru.`
          );
        }

        return {
          ...existingBooking,
          isIdempotentReplay: true,
        };
      }
    }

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

    // 3. Cutoff & Last-minute Logic (Kebijakan H-2 / 48 Jam)
    const now = new Date();
    const departureTime = new Date(schedule.departureDate).getTime();
    if (now.getTime() >= departureTime) {
      throw new Error(
        "Pemesanan ditutup karena jadwal keberangkatan ini telah terlewat"
      );
    }

    const cutoffDate = schedule.bookingCutoffAt
      ? new Date(schedule.bookingCutoffAt)
      : calculateH2BookingCutoff(schedule.departureDate);
    const isCutoffPassed = now.getTime() >= cutoffDate.getTime();
    let isLastMinute = false;
    let approvalStatus: "NOT_REQUIRED" | "PENDING" = "NOT_REQUIRED";
    let approvalExpiresAt: Date | null = null;

    if (isCutoffPassed) {
      // Kebijakan resmi: Pemesanan dalam H-2 selalu diperbolehkan sampai waktu keberangkatan,
      // tetapi berstatus last-minute dan wajib mendapatkan persetujuan admin sebelum pembayaran.
      isLastMinute = true;
      approvalStatus = "PENDING";
      // Approval expires at departure date or 24 hours from now, whichever is earlier
      const maxApprovalTime = now.getTime() + 24 * 60 * 60 * 1000;
      approvalExpiresAt = new Date(Math.min(departureTime, maxApprovalTime));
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
    // SEC-03: Sync reservationExpiresAt with approvalExpiresAt for pending last-minute booking,
    // or standard 60 minutes payment window (capped at departure) for regular booking
    const reservationExpiresAt =
      approvalStatus === "PENDING" && approvalExpiresAt
        ? approvalExpiresAt
        : new Date(Math.min(departureTime, now.getTime() + 60 * 60 * 1000));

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
        termsSnapshot: (() => {
          const baseTerms = formatBookingTermsWithSnapshot(
            trip.termsAndConditions || "",
            depositSnapshot
          );
          if (!idempotencyKey) return baseTerms;
          const tag = `${IDEMPOTENCY_TAG_PREFIX}${JSON.stringify({
            key: idempotencyKey,
            fingerprint,
            createdAt: now.toISOString(),
          })}${IDEMPOTENCY_TAG_SUFFIX}\n`;
          return `${tag}${baseTerms}`;
        })(),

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
  }, { maxWait: 10000, timeout: 15000 });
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

      // 1. Cek apakah refund untuk pembayaran spesifik ini sudah pernah dicatat
      const existingRefund = await tx.tripRefund.findFirst({
        where: {
          paymentId: payment.id,
          status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] },
        },
      });

      let createdRefund = existingRefund;
      if (!existingRefund) {
        // 2. Cek total refund aktif yang sudah ada pada booking ini untuk mencegah over-refunding
        const activeRefunds = await tx.tripRefund.findMany({
          where: {
            bookingId: booking.id,
            status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] },
          },
        });
        const totalActiveRefundAmount = activeRefunds.reduce(
          (sum, r) => sum + Number(r.requestedAmount),
          0
        );

        // Maksimum refund baru tidak boleh melebihi sisa uang masuk yang belum di-refund
        const remainingUnrefunded = Math.max(0, newPaidAmount - totalActiveRefundAmount);
        const safeRefundAmount = Math.min(options.grossAmount, remainingUnrefunded);

        if (safeRefundAmount > 0) {
          try {
            createdRefund = await tx.tripRefund.create({
              data: {
                bookingId: booking.id,
                paymentId: payment.id,
                requestedAmount: new Prisma.Decimal(safeRefundAmount),
                status: "REQUESTED",
                reason: refundReason,
                adminNotes: `Notifikasi pembayaran masuk pada ${now.toISOString()} untuk pemesanan berstatus ${booking.status}. Order ID: ${options.midtransOrderId}.`,
                requestedById: booking.buyerId,
                requestedAt: now,
              },
            });
          } catch (refundErr) {
            console.error("[confirmTripPayment] Gagal mencatat TripRefund (inactive booking):", refundErr);
          }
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
        where: {
          paymentId: payment.id,
          status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] },
        },
      });

      let createdRefund = existingRefund;
      if (!existingRefund && overpaidAmount > 0) {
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
  }, { timeout: 15000, maxWait: 10000 });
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
      const cancelRes = await cancelMidtransTransaction(payment.midtransOrderId, {
        expectedAmount: Number(payment.amount),
      });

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
    const qrAction = (data as any).actions?.find((a: any) => a.name === "generate-qr-code" || a.name === "generate-qr-code-v2");
    const deepLinkAction = (data as any).actions?.find((a: any) => a.name === "deeplink-redirect");
    const rawQrString = (data as any).qr_string || payment.qrString || null;
    let resolvedQrUrl: string | null = null;
    let resolvedQrString: string | null = null;
    if (isValidQrisString(rawQrString)) {
      resolvedQrString = rawQrString;
      try {
        resolvedQrUrl = await generateLocalQrDataUrl(rawQrString);
      } catch (qrErr) {
        console.error("[reconcileTripPayment] Gagal generate local QR data URL:", qrErr);
        resolvedQrUrl = null;
      }
    } else if (
      qrAction?.url &&
      (qrAction.url.startsWith("https://api.midtrans.com") ||
        qrAction.url.startsWith("https://api.sandbox.midtrans.com") ||
        qrAction.url.startsWith("data:image/"))
    ) {
      resolvedQrUrl = qrAction.url;
    } else if (
      payment.qrUrl &&
      (payment.qrUrl.startsWith("data:image/") ||
        payment.qrUrl.startsWith("https://api.midtrans.com") ||
        payment.qrUrl.startsWith("https://api.sandbox.midtrans.com"))
    ) {
      resolvedQrUrl = payment.qrUrl;
      resolvedQrString = payment.qrString || null;
    }
    const resolvedExpiry = (data as any).expiry_time ? new Date((data as any).expiry_time) : payment.expiryTime;

    await prisma.tripPayment.updateMany({
      where: { id: payment.id, status: { not: "SUCCESS" } },
      data: {
        status: "PENDING",
        midtransTransactionId: resolvedTxId,
        vaNumber: resolvedVa,
        bank: resolvedBank,
        billKey: resolvedBillKey,
        billerCode: resolvedBillerCode,
        qrUrl: resolvedQrUrl,
        qrString: resolvedQrString,
        deepLinkUrl: deepLinkAction?.url || payment.deepLinkUrl || null,
        expiryTime: resolvedExpiry,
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
// Helper Pemulihan Pembayaran Checkout (SEC-06 & Tahap 2.2 P0 Hardening)
// =============================================================================

export interface RecoverCheckoutPaymentOptions {
  booking: any;
  activePayment: any;
  customer?: {
    name?: string;
    email?: string;
    phone?: string;
  };
}

export interface RecoverCheckoutPaymentResult {
  success: boolean;
  status:
    | "RECOVERED_PENDING"
    | "RECOVERED_SUCCESS"
    | "TERMINATED"
    | "UNCERTAIN"
    | "RECHARGED";
  paymentData: NormalizedPaymentDetails | null;
  paymentRecord: any;
  bookingRecord?: any;
  errorMessage?: string;
  httpStatus?: number;
}

export async function recoverCheckoutPayment({
  booking,
  activePayment,
  customer,
}: RecoverCheckoutPaymentOptions): Promise<RecoverCheckoutPaymentResult> {
  // 1. Guard: Booking yang sudah EXPIRED atau CANCELLED tidak dapat dipulihkan
  if (booking.status === "EXPIRED" || booking.status === "CANCELLED") {
    return {
      success: false,
      status: "TERMINATED",
      paymentData: null,
      paymentRecord: activePayment,
      errorMessage: `Pemesanan ini telah ${
        booking.status === "EXPIRED" ? "kedaluwarsa" : "dibatalkan"
      }. Silakan lakukan pemesanan baru.`,
      httpStatus: 400,
    };
  }

  // Guard: Batas waktu reservasi booking sudah lewat
  if (
    booking.reservationExpiresAt &&
    new Date(booking.reservationExpiresAt).getTime() < Date.now()
  ) {
    return {
      success: false,
      status: "TERMINATED",
      paymentData: null,
      paymentRecord: activePayment,
      errorMessage:
        "Batas waktu reservasi pemesanan ini telah kedaluwarsa. Silakan lakukan pemesanan baru.",
      httpStatus: 400,
    };
  }

  // 2. Periksa apakah instruksi pembayaran sudah lengkap tersimpan secara lokal
  const hasInstructions = Boolean(
    activePayment.paymentInstructions ||
      activePayment.vaNumber ||
      activePayment.qrUrl ||
      activePayment.billKey
  );

  if (hasInstructions) {
    const data: NormalizedPaymentDetails =
      (activePayment.paymentInstructions as any) || {
        orderId: activePayment.midtransOrderId,
        transactionId: activePayment.midtransTransactionId || undefined,
        paymentMethod: activePayment.paymentMethod,
        grossAmount: Number(activePayment.amount),
        vaNumber: activePayment.vaNumber || undefined,
        bank: activePayment.bank || undefined,
        billerCode: activePayment.billerCode || undefined,
        billKey: activePayment.billKey || undefined,
        qrUrl: activePayment.qrUrl || undefined,
        qrString: activePayment.qrString || undefined,
        deepLinkUrl: activePayment.deepLinkUrl || undefined,
        expiryTime: activePayment.expiryTime
          ? new Date(activePayment.expiryTime).toISOString()
          : undefined,
      };

    return {
      success: true,
      status: "RECOVERED_PENDING",
      paymentData: data,
      paymentRecord: activePayment,
    };
  }

  // 3. Instruksi kosong -> Hubungi checkMidtransStatus untuk verifikasi ground truth
  const expectedAmount = Number(activePayment.amount);
  const statusCheck = await checkMidtransStatus(activePayment.midtransOrderId, {
    retries: 1,
    retryDelayMs: 1000,
  });

  // Kasus 4 — Status API timeout, network error, atau uncertain
  if (statusCheck.isUncertain) {
    return {
      success: false,
      status: "UNCERTAIN",
      paymentData: null,
      paymentRecord: activePayment,
      errorMessage:
        "Status transaksi pembayaran sebelumnya sedang dalam proses verifikasi gateway. Mohon tunggu beberapa saat sebelum mencoba kembali.",
      httpStatus: 503,
    };
  }

  // Kasus 5 — Status API memberikan transaksi tidak ditemukan (404 terverifikasi)
  // Transaksi belum terbentuk di gateway -> boleh coba charge ulang dengan order ID & payment record yang SAMA
  if (!statusCheck.isFound && statusCheck.statusCode === "404") {
    try {
      const chargeRes = await createMidtransCharge({
        orderId: activePayment.midtransOrderId,
        amount: expectedAmount,
        paymentMethod: activePayment.paymentMethod || "qris",
        customer: {
          first_name: customer?.name || booking.customerName,
          email: customer?.email || booking.customerEmail,
          phone: customer?.phone || booking.customerPhone,
        },
        itemDetails: [
          {
            id: booking.tripId,
            name: `${booking.tripTitleSnapshot || "Trip Banyuwangi"} (${
              activePayment.purpose === "DOWN_PAYMENT"
                ? "Uang Muka / DP"
                : "Pembayaran Penuh"
            })`.slice(0, 50),
            price: Math.round(expectedAmount),
            quantity: 1,
          },
        ],
      });

      const normalized = await parseChargeResponse(
        chargeRes,
        activePayment.paymentMethod || "qris"
      );

      const updated = await prisma.tripPayment.update({
        where: { id: activePayment.id },
        data: {
          midtransTransactionId: normalized.transactionId || null,
          vaNumber: normalized.vaNumber || null,
          bank: normalized.bank || null,
          billerCode: normalized.billerCode || null,
          billKey: normalized.billKey || null,
          qrUrl: normalized.qrUrl || null,
          qrString: normalized.qrString || null,
          deepLinkUrl: normalized.deepLinkUrl || null,
          expiryTime: normalized.expiryTime
            ? new Date(normalized.expiryTime)
            : null,
          paymentInstructions: (normalized as unknown) as Prisma.InputJsonValue,
        },
      });

      return {
        success: true,
        status: "RECHARGED",
        paymentData: normalized,
        paymentRecord: updated,
      };
    } catch (retryChargeErr: any) {
      console.error(
        `[recoverCheckoutPayment] Gagal charge ulang 404 order '${activePayment.midtransOrderId}':`,
        retryChargeErr
      );
      return {
        success: false,
        status: "UNCERTAIN",
        paymentData: null,
        paymentRecord: activePayment,
        errorMessage:
          "Gagal menginisialisasi pembayaran gateway. Silakan coba beberapa saat lagi.",
        httpStatus: 503,
      };
    }
  }

  // Kasus B: Transaksi ditemukan di gateway (isFound: true)
  if (statusCheck.isFound && statusCheck.data) {
    const data = statusCheck.data;

    // A. Validasi order_id
    if (
      !data.order_id ||
      String(data.order_id).trim() !== String(activePayment.midtransOrderId).trim()
    ) {
      console.error(
        `[recoverCheckoutPayment] Order ID mismatch: gateway='${data.order_id}', lokal='${activePayment.midtransOrderId}'`
      );
      return {
        success: false,
        status: "UNCERTAIN",
        paymentData: null,
        paymentRecord: activePayment,
        errorMessage:
          "Validasi integritas data transaksi gateway gagal (order ID tidak cocok).",
        httpStatus: 400,
      };
    }

    // B. Validasi gross_amount (integer cents comparison)
    const rawGross = Number((data as any).gross_amount);
    if (
      !Number.isFinite(rawGross) ||
      isNaN(rawGross) ||
      Math.round(rawGross * 100) !== Math.round(expectedAmount * 100) ||
      Math.abs(rawGross - expectedAmount) >= 0.001
    ) {
      console.error(
        `[recoverCheckoutPayment] Gross amount mismatch: gateway='${rawGross}', lokal='${expectedAmount}'`
      );
      return {
        success: false,
        status: "UNCERTAIN",
        paymentData: null,
        paymentRecord: activePayment,
        errorMessage:
          "Validasi integritas data transaksi gateway gagal (nominal tagihan tidak cocok).",
        httpStatus: 400,
      };
    }

    const txStatus = (
      statusCheck.transactionStatus ||
      data.transaction_status ||
      ""
    ).toLowerCase();

    // Kasus 2 — Settlement atau Capture (Sudah dibayar di gateway)
    if (txStatus === "settlement" || txStatus === "capture") {
      const recon = await reconcileTripPayment(activePayment.midtransOrderId);
      if (recon.status === "SUCCESS") {
        return {
          success: true,
          status: "RECOVERED_SUCCESS",
          paymentData: null,
          paymentRecord: recon.payment,
          bookingRecord: recon.booking,
        };
      }
      return {
        success: false,
        status: "UNCERTAIN",
        paymentData: null,
        paymentRecord: activePayment,
        errorMessage:
          recon.message || "Rekonsiliasi pembayaran sukses tidak dapat dipastikan.",
        httpStatus: 503,
      };
    }

    // Kasus 1 — Pending (Masih menunggu pembayaran)
    if (txStatus === "pending") {
      const va = data.va_numbers?.[0];
      const resolvedVa = va?.va_number || (data as any).permata_va_number || null;
      const resolvedBank = va?.bank || null;
      const resolvedBillKey = (data as any).bill_key || null;
      const resolvedBillerCode =
        (data as any).biller_code || (data as any).bill_code || null;
      const qrAction = (data as any).actions?.find(
        (a: any) =>
          a.name === "generate-qr-code" || a.name === "generate-qr-code-v2"
      );
      const deepLinkAction = (data as any).actions?.find(
        (a: any) => a.name === "deeplink-redirect"
      );
      const rawQrString = (data as any).qr_string || null;
      let resolvedQrUrl: string | null = null;
      let resolvedQrString: string | null = null;
      if (isValidQrisString(rawQrString)) {
        resolvedQrString = rawQrString;
        try {
          resolvedQrUrl = await generateLocalQrDataUrl(rawQrString);
        } catch (qrErr) {
          console.error("[recoverCheckoutPayment] Gagal generate local QR data URL:", qrErr);
          resolvedQrUrl = null;
        }
      } else if (
        qrAction?.url &&
        (qrAction.url.startsWith("https://api.midtrans.com") ||
          qrAction.url.startsWith("https://api.sandbox.midtrans.com") ||
          qrAction.url.startsWith("data:image/"))
      ) {
        resolvedQrUrl = qrAction.url;
      }
      const resolvedExpiry = (data as any).expiry_time
        ? new Date((data as any).expiry_time)
        : (data as any).transaction_time
        ? new Date(
            new Date((data as any).transaction_time).getTime() +
              24 * 3600 * 1000
          )
        : null;

      const normalizedData: NormalizedPaymentDetails = {
        orderId: activePayment.midtransOrderId,
        transactionId:
          data.transaction_id ||
          activePayment.midtransTransactionId ||
          undefined,
        paymentMethod: activePayment.paymentMethod,
        paymentType: activePayment.paymentMethod || "qris",
        grossAmount: expectedAmount,
        vaNumber: resolvedVa || undefined,
        bank: resolvedBank || undefined,
        billerCode: resolvedBillerCode || undefined,
        billKey: resolvedBillKey || undefined,
        qrUrl: resolvedQrUrl || undefined,
        qrString: resolvedQrString || undefined,
        deepLinkUrl: deepLinkAction?.url || undefined,
        expiryTime: resolvedExpiry ? resolvedExpiry.toISOString() : undefined,
      };

      const updated = await prisma.tripPayment.update({
        where: { id: activePayment.id },
        data: {
          midtransTransactionId:
            data.transaction_id ||
            activePayment.midtransTransactionId ||
            null,
          vaNumber: resolvedVa,
          bank: resolvedBank,
          billKey: resolvedBillKey,
          billerCode: resolvedBillerCode,
          qrUrl: resolvedQrUrl,
          qrString: resolvedQrString,
          deepLinkUrl: deepLinkAction?.url || null,
          expiryTime: resolvedExpiry,
          paymentInstructions: (normalizedData as unknown) as Prisma.InputJsonValue,
        },
      });

      return {
        success: true,
        status: "RECOVERED_PENDING",
        paymentData: normalizedData,
        paymentRecord: updated,
      };
    }

    // Kasus 3 — Expire, Cancel, Deny
    if (txStatus === "expire" || txStatus === "cancel" || txStatus === "deny") {
      const newStatus = txStatus === "expire" ? "EXPIRED" : "CANCELLED";
      await prisma.tripPayment.updateMany({
        where: { id: activePayment.id, status: { not: "SUCCESS" } },
        data: { status: newStatus },
      });
      return {
        success: false,
        status: "TERMINATED",
        paymentData: null,
        paymentRecord: activePayment,
        errorMessage:
          "Transaksi pembayaran sebelumnya telah kedaluwarsa atau dibatalkan di gateway. Silakan lakukan pemesanan baru.",
        httpStatus: 400,
      };
    }

    // Kasus: Status tidak dikenal
    return {
      success: false,
      status: "UNCERTAIN",
      paymentData: null,
      paymentRecord: activePayment,
      errorMessage: `Status transaksi gateway '${txStatus}' tidak dikenal.`,
      httpStatus: 400,
    };
  }

  // Jika kondisi tidak dapat dipastikan
  return {
    success: false,
    status: "UNCERTAIN",
    paymentData: null,
    paymentRecord: activePayment,
    errorMessage:
      statusCheck.error ||
      "Status transaksi gateway tidak dapat ditentukan. Silakan coba beberapa saat lagi.",
    httpStatus: 503,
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
  bankAccount?: {
    bankName: string;
    accountNumber: string;
    accountHolderName: string;
  };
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
  const calculatedRefund = Math.max(
    0,
    Math.min(
      baseToRefund,
      Math.round(baseToRefund * (percentage / 100))
    )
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

/**
 * Validasi ketat nominal refund untuk memastikan integritas keuangan:
 * - requestedAmount tidak boleh negatif atau NaN
 * - approvedAmount (jika diisi) tidak boleh negatif dan tidak boleh melebihi requestedAmount
 * - processedAmount (jika diisi) tidak boleh negatif dan tidak boleh melebihi approvedAmount
 */
export function validateRefundAmounts(params: {
  requestedAmount: Prisma.Decimal | number;
  approvedAmount?: Prisma.Decimal | number | null;
  processedAmount?: Prisma.Decimal | number | null;
}): { isValid: boolean; error?: string } {
  const req = Number(params.requestedAmount);
  if (isNaN(req) || req < 0) {
    return {
      isValid: false,
      error: "requestedAmount tidak boleh bernilai negatif atau NaN",
    };
  }

  if (params.approvedAmount !== undefined && params.approvedAmount !== null) {
    const app = Number(params.approvedAmount);
    if (isNaN(app) || app < 0) {
      return {
        isValid: false,
        error: "approvedAmount tidak boleh bernilai negatif atau NaN",
      };
    }
    if (app > req) {
      return {
        isValid: false,
        error: `approvedAmount (Rp${app.toLocaleString("id-ID")}) tidak boleh melebihi requestedAmount (Rp${req.toLocaleString("id-ID")})`,
      };
    }
  }

  if (params.processedAmount !== undefined && params.processedAmount !== null) {
    const proc = Number(params.processedAmount);
    if (isNaN(proc) || proc < 0) {
      return {
        isValid: false,
        error: "processedAmount tidak boleh bernilai negatif atau NaN",
      };
    }
    const maxAllowed =
      params.approvedAmount !== undefined && params.approvedAmount !== null
        ? Number(params.approvedAmount)
        : req;
    if (proc > maxAllowed) {
      return {
        isValid: false,
        error: `processedAmount (Rp${proc.toLocaleString("id-ID")}) tidak boleh melebihi approvedAmount (Rp${maxAllowed.toLocaleString("id-ID")})`,
      };
    }
  }

  return { isValid: true };
}

export async function cancelTripBooking(options: CancelBookingOptions) {
  // 1. Preliminary check & gather pending payment details
  const initialBooking = await prisma.tripBooking.findUnique({
    where: { id: options.bookingId },
    include: {
      schedule: true,
      payments: {
        where: {
          status: { in: ["PENDING", "SUCCESS"] },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!initialBooking) {
    throw new Error("Pemesanan trip tidak ditemukan");
  }

  if (initialBooking.status === "CANCELLED") {
    throw new Error("Pemesanan ini sudah dibatalkan sebelumnya");
  }

  if (initialBooking.status === "EXPIRED") {
    throw new Error("Pemesanan yang telah kedaluwarsa tidak dapat dibatalkan");
  }

  if (initialBooking.status === "COMPLETED") {
    throw new Error("Pemesanan yang telah selesai tidak dapat dibatalkan");
  }

  // 2. SEC-07: Identify pending Midtrans payments and attempt cancellation on gateway OUTSIDE DB transaction
  const pendingPayments = initialBooking.payments.filter((p) => p.status === "PENDING");
  let isPaidAtGateway = false;
  let cancelSuccess = true;
  let cancelMessage: string | null = null;

  for (const p of pendingPayments) {
    try {
      const cancelRes = await cancelMidtransTransaction(p.midtransOrderId, {
        expectedAmount: Number(p.amount),
      });
      if (cancelRes.isAlreadyPaid) {
        isPaidAtGateway = true;
      } else if (!cancelRes.success && !cancelRes.isAlreadyCancelled && !cancelRes.isAlreadyExpired) {
        cancelSuccess = false;
        cancelMessage = cancelRes.statusMessage || cancelRes.statusCode;
      }
    } catch (err: any) {
      cancelSuccess = false;
      cancelMessage = err.message || String(err);
    }
  }

  const now = new Date();

  // 3. Atomic Database Update with Row Locking
  return await prisma.$transaction(async (tx) => {
    // Pessimistic row locking on booking and schedule
    await tx.$queryRaw`SELECT id FROM "TripBooking" WHERE id = ${options.bookingId} FOR UPDATE;`;
    await tx.$queryRaw`SELECT id FROM "TripSchedule" WHERE id = ${initialBooking.scheduleId} FOR UPDATE;`;
    await tx.$queryRaw`SELECT id FROM "TripPayment" WHERE "bookingId" = ${options.bookingId} FOR UPDATE;`;

    const booking = (await tx.tripBooking.findUnique({
      where: { id: options.bookingId },
      include: {
        schedule: true,
        payments: true,
      },
    }))!;

    if (booking.status === "CANCELLED") {
      throw new Error("Pemesanan ini sudah dibatalkan sebelumnya");
    }

    const schedule = booking.schedule;

    // Check if any payment is SUCCESS locally or at gateway
    const hasSuccessPayment =
      isPaidAtGateway ||
      booking.payments.some((p) => p.status === "SUCCESS") ||
      Number(booking.paidAmount) > 0 ||
      booking.status === "CONFIRMED";

    // CASE A: Booking was PAID / CONFIRMED (or detected as paid at gateway)
    if (hasSuccessPayment) {
      let newlyVerifiedAmount = 0;
      // If payment was verified at gateway during cancel call, update local payment record
      if (isPaidAtGateway) {
        for (const p of pendingPayments) {
          await tx.tripPayment.update({
            where: { id: p.id },
            data: {
              status: "SUCCESS",
              paidAt: now,
            },
          });
          newlyVerifiedAmount += Number(p.amount);
        }
      }

      const effectivePaidAmount = Number(booking.paidAmount) + newlyVerifiedAmount;

      // Release booked seats (or held seats if was pending payment)
      if (booking.status === "CONFIRMED") {
        await tx.tripSchedule.update({
          where: { id: schedule.id },
          data: {
            bookedCount: {
              decrement: booking.totalSeats,
            },
            ...(schedule.status === "CLOSED" ? { status: "OPEN" } : {}),
          },
        });
      } else if (booking.seatsHeld > 0) {
        await tx.tripSchedule.update({
          where: { id: schedule.id },
          data: {
            heldCount: {
              decrement: booking.seatsHeld,
            },
          },
        });
      }

      // Check existing active refunds for this booking to prevent duplicate refund calculation
      const existingActiveRefunds = await tx.tripRefund.findMany({
        where: {
          bookingId: booking.id,
          status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] },
        },
      });
      const totalActiveRefunds = existingActiveRefunds.reduce(
        (sum, r) => sum + Number(r.requestedAmount),
        0
      );

      // Calculate refund based on snapshot policy with effective paid amount
      const refundCalc = calculateTripRefundAmount(
        {
          isDeposit: booking.isDeposit,
          depositAmount: booking.depositAmount,
          paidAmount: effectivePaidAmount,
          departureDateSnapshot: booking.departureDateSnapshot,
        },
        now
      );

      // Net new refund to request (prevent duplicate if already requested)
      const netRefundAmount = Math.max(0, refundCalc.refundAmount - totalActiveRefunds);

      // Identify the most relevant payment to link (e.g. settlement payment or primary success payment)
      const allSuccessPayments = [
        ...booking.payments.filter((p) => p.status === "SUCCESS"),
        ...(isPaidAtGateway ? pendingPayments : []),
      ];
      const eligiblePayment = booking.isDeposit
        ? allSuccessPayments.find((p) => p.purpose !== "DOWN_PAYMENT") ?? allSuccessPayments[allSuccessPayments.length - 1]
        : allSuccessPayments[0];

      let createdRefund = null;
      if (netRefundAmount > 0) {
        createdRefund = await tx.tripRefund.create({
          data: {
            bookingId: booking.id,
            paymentId: eligiblePayment?.id ?? null,
            requestedAmount: new Prisma.Decimal(netRefundAmount),
            status: "REQUESTED",
            reason: options.reason,
            bankName: options.bankAccount?.bankName?.trim() || null,
            accountNumber: options.bankAccount?.accountNumber?.trim() || null,
            accountHolderName: options.bankAccount?.accountHolderName?.trim() || null,
            adminNotes: isPaidAtGateway
              ? `Pembayaran terkonfirmasi berhasil di gateway saat pembatalan diajukan. ${refundCalc.explanation}`
              : refundCalc.explanation,
            requestedById: options.cancelledById,
            requestedAt: now,
          },
        });
      } else if (existingActiveRefunds.length > 0) {
        createdRefund = existingActiveRefunds[0];
      }

      const updated = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancellationReason: options.reason,
          cancelledAt: now,
          cancelledBy: options.cancelledById,
          paidAmount: new Prisma.Decimal(effectivePaidAmount),
          seatsHeld: 0,
        },
      });

      return {
        booking: updated,
        refund: createdRefund,
        refundCalculation: refundCalc,
        gatewayCancelled: false,
        message: isPaidAtGateway
          ? `Pemesanan dibatalkan. Pembayaran Anda telah terkonfirmasi di gateway dan pengajuan refund telah dibuat untuk diproses admin.`
          : `Pemesanan berhasil dibatalkan. ${refundCalc.explanation}`,
      };
    }

    // CASE B: Booking is PENDING_PAYMENT and NOT paid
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

    // If Midtrans cancel succeeded, mark pending payments CANCELLED in DB
    if (cancelSuccess) {
      await tx.tripPayment.updateMany({
        where: {
          bookingId: booking.id,
          status: "PENDING",
        },
        data: {
          status: "CANCELLED",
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
      refundCalculation: null,
      gatewayCancelled: cancelSuccess,
      message: cancelSuccess
        ? "Pemesanan berhasil dibatalkan dan transaksi pembayaran di payment gateway telah dibatalkan."
        : "Pemesanan berhasil dibatalkan. Pembatalan gateway sedang diverifikasi.",
    };
  }, { timeout: 15000, maxWait: 10000 });
}

// =============================================================================
// 3.1. Refund Lifecycle Management (Admin & Buyer)
// =============================================================================

export interface ApproveTripRefundOptions {
  refundId: string;
  approvedAmount?: number;
  adminNotes?: string;
}

export async function approveTripRefund(
  adminId: string,
  options: ApproveTripRefundOptions
) {
  if (!adminId) {
    throw new Error("Admin ID wajib disertakan untuk menyetujui refund.");
  }
  if (!options.refundId) {
    throw new Error("Refund ID wajib disertakan.");
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Pessimistic row locking on TripRefund to prevent concurrent double-approval
    await tx.$executeRaw`SELECT id FROM "TripRefund" WHERE id = ${options.refundId} FOR UPDATE;`;

    const refund = await tx.tripRefund.findUnique({
      where: { id: options.refundId },
      include: {
        booking: true,
      },
    });

    if (!refund) {
      throw new Error("Pengajuan refund tidak ditemukan.");
    }

    if (refund.status !== "REQUESTED") {
      throw new Error(
        `Pengajuan refund tidak dapat disetujui karena status saat ini adalah ${refund.status}. Hanya pengajuan berstatus REQUESTED yang dapat disetujui.`
      );
    }

    const reqAmount = Number(refund.requestedAmount);
    const appAmount =
      options.approvedAmount !== undefined && options.approvedAmount !== null
        ? Math.round(Number(options.approvedAmount))
        : reqAmount;

    // 2. Validate refund amounts
    const amountVal = validateRefundAmounts({
      requestedAmount: refund.requestedAmount,
      approvedAmount: appAmount,
    });
    if (!amountVal.isValid) {
      throw new Error(amountVal.error || "Validasi nominal approved refund gagal.");
    }

    // 3. Verify total active refunds across booking does not exceed total paidAmount
    const otherActiveRefunds = await tx.tripRefund.findMany({
      where: {
        bookingId: refund.bookingId,
        id: { not: refund.id },
        status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] },
      },
    });

    const otherActiveSum = otherActiveRefunds.reduce(
      (sum, r) => sum + Number(r.approvedAmount ?? r.requestedAmount),
      0
    );

    const paidAmount = Number(refund.booking.paidAmount);
    if (otherActiveSum + appAmount > paidAmount) {
      throw new Error(
        `Total refund (Rp${(otherActiveSum + appAmount).toLocaleString("id-ID")}) melebihi total pembayaran yang diterima (Rp${paidAmount.toLocaleString("id-ID")}).`
      );
    }

    const updated = await tx.tripRefund.update({
      where: { id: refund.id },
      data: {
        status: "APPROVED",
        approvedAmount: new Prisma.Decimal(appAmount),
        approvedById: adminId,
        approvedAt: new Date(),
        adminNotes:
          options.adminNotes !== undefined && options.adminNotes !== null
            ? options.adminNotes.trim() || null
            : refund.adminNotes,
      },
      include: {
        booking: true,
        approvedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return {
      success: true,
      message: `Pengajuan refund sebesar Rp${appAmount.toLocaleString("id-ID")} berhasil disetujui.`,
      refund: updated,
    };
  });
}

export interface RejectTripRefundOptions {
  refundId: string;
  rejectionReason: string;
  adminNotes?: string;
}

export async function rejectTripRefund(
  adminId: string,
  options: RejectTripRefundOptions
) {
  if (!adminId) {
    throw new Error("Admin ID wajib disertakan untuk menolak refund.");
  }
  if (!options.refundId) {
    throw new Error("Refund ID wajib disertakan.");
  }
  const reason = options.rejectionReason?.trim();
  if (!reason || reason.length < 5) {
    throw new Error("Alasan penolakan minimal 5 karakter.");
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Pessimistic row locking on TripRefund to prevent concurrent actions
    await tx.$executeRaw`SELECT id FROM "TripRefund" WHERE id = ${options.refundId} FOR UPDATE;`;

    const refund = await tx.tripRefund.findUnique({
      where: { id: options.refundId },
      include: {
        booking: true,
      },
    });

    if (!refund) {
      throw new Error("Pengajuan refund tidak ditemukan.");
    }

    if (refund.status !== "REQUESTED") {
      throw new Error(
        `Pengajuan refund tidak dapat ditolak karena status saat ini adalah ${refund.status}. Hanya pengajuan berstatus REQUESTED yang dapat ditolak.`
      );
    }

    // Booking status remains CANCELLED and seats are NOT altered (rejection of refund does not restore quota)
    const updated = await tx.tripRefund.update({
      where: { id: refund.id },
      data: {
        status: "REJECTED",
        rejectionReason: reason,
        rejectedById: adminId,
        rejectedAt: new Date(),
        adminNotes:
          options.adminNotes !== undefined && options.adminNotes !== null
            ? options.adminNotes.trim() || null
            : refund.adminNotes,
      },
      include: {
        booking: true,
        rejectedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return {
      success: true,
      message: "Pengajuan refund berhasil ditolak.",
      refund: updated,
    };
  });
}

export interface ProcessTripRefundOptions {
  refundId: string;
  processedAmount?: number;
  transferProofUrl: string;
  adminNotes?: string;
}

export async function processTripRefund(
  adminId: string,
  options: ProcessTripRefundOptions
) {
  if (!adminId) {
    throw new Error("Admin ID wajib disertakan untuk memproses refund.");
  }
  if (!options.refundId) {
    throw new Error("Refund ID wajib disertakan.");
  }
  const proofUrl = options.transferProofUrl?.trim();
  if (!proofUrl) {
    throw new Error("Bukti transfer (transferProofUrl) wajib disertakan untuk menyelesaikan refund.");
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Pessimistic row locking to prevent concurrent double processing
    await tx.$executeRaw`SELECT id FROM "TripRefund" WHERE id = ${options.refundId} FOR UPDATE;`;

    const refund = await tx.tripRefund.findUnique({
      where: { id: options.refundId },
      include: {
        booking: true,
      },
    });

    if (!refund) {
      throw new Error("Pengajuan refund tidak ditemukan.");
    }

    if (refund.status !== "APPROVED") {
      throw new Error(
        `Refund tidak dapat diproses karena status saat ini adalah ${refund.status}. Hanya refund berstatus APPROVED yang dapat diproses pembayarannya.`
      );
    }

    // 2. Validate bank account details are present before disbursement
    if (!refund.bankName || !refund.accountNumber || !refund.accountHolderName) {
      throw new Error(
        "Refund tidak dapat diproses karena informasi rekening bank tujuan transfer belum dilengkapi oleh pembeli."
      );
    }

    const approvedAmount = Number(refund.approvedAmount ?? refund.requestedAmount);
    const procAmount =
      options.processedAmount !== undefined && options.processedAmount !== null
        ? Math.round(Number(options.processedAmount))
        : approvedAmount;

    // 3. Financial invariant check (processedAmount <= approvedAmount)
    const val = validateRefundAmounts({
      requestedAmount: refund.requestedAmount,
      approvedAmount: refund.approvedAmount ?? refund.requestedAmount,
      processedAmount: procAmount,
    });
    if (!val.isValid) {
      throw new Error(val.error || "Validasi nominal processed refund gagal.");
    }

    const updated = await tx.tripRefund.update({
      where: { id: refund.id },
      data: {
        status: "PROCESSED",
        processedAmount: new Prisma.Decimal(procAmount),
        transferProofUrl: proofUrl,
        processedById: adminId,
        processedAt: new Date(),
        adminNotes:
          options.adminNotes !== undefined && options.adminNotes !== null
            ? options.adminNotes.trim() || null
            : refund.adminNotes,
      },
      include: {
        booking: true,
        processedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return {
      success: true,
      message: `Refund sebesar Rp${procAmount.toLocaleString("id-ID")} berhasil diproses dan dana telah ditandai ditransfer.`,
      refund: updated,
    };
  });
}

export interface UpdateTripRefundBankAccountOptions {
  refundId?: string;
  bookingId?: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}

export async function updateTripRefundBankAccount(
  buyerId: string,
  options: UpdateTripRefundBankAccountOptions
) {
  if (!buyerId) {
    throw new Error("ID pengguna wajib disertakan.");
  }
  const bankName = options.bankName?.trim();
  const accountNumber = options.accountNumber?.trim();
  const accountHolderName = options.accountHolderName?.trim();

  if (!bankName) throw new Error("Nama bank wajib diisi.");
  if (!accountNumber || !/^[0-9\-]+$/.test(accountNumber)) {
    throw new Error("Nomor rekening hanya boleh berisi angka dan strip.");
  }
  if (!accountHolderName) throw new Error("Nama pemilik rekening wajib diisi.");

  return await prisma.$transaction(async (tx) => {
    let refund = null;
    if (options.refundId) {
      await tx.$executeRaw`SELECT id FROM "TripRefund" WHERE id = ${options.refundId} FOR UPDATE;`;
      refund = await tx.tripRefund.findUnique({
        where: { id: options.refundId },
        include: { booking: true },
      });
    } else if (options.bookingId) {
      // Find latest pending/approved refund for this booking
      const found = await tx.tripRefund.findFirst({
        where: {
          bookingId: options.bookingId,
          status: { in: ["REQUESTED", "APPROVED"] },
        },
        orderBy: { createdAt: "desc" },
      });
      if (found) {
        await tx.$executeRaw`SELECT id FROM "TripRefund" WHERE id = ${found.id} FOR UPDATE;`;
        refund = await tx.tripRefund.findUnique({
          where: { id: found.id },
          include: { booking: true },
        });
      }
    }

    if (!refund) {
      throw new Error("Data refund tidak ditemukan.");
    }

    // STRICT OWNER CHECK: Validate refund.booking.buyerId against authenticated session buyerId
    if (refund.booking.buyerId !== buyerId) {
      throw new Error("Anda tidak berhak mengubah informasi rekening untuk pesanan ini.");
    }

    // Status checks: Cannot change if PROCESSED or REJECTED
    if (refund.status === "PROCESSED") {
      throw new Error("Informasi rekening tidak dapat diubah karena refund telah selesai diproses.");
    }
    if (refund.status === "REJECTED") {
      throw new Error("Informasi rekening tidak dapat diubah karena pengajuan refund telah ditolak.");
    }

    // Financial protection: if already APPROVED, reset to REQUESTED so admin verifies the new account before payout
    let nextStatus = refund.status;
    let updatedNotes = refund.adminNotes || "";
    if (refund.status === "APPROVED") {
      nextStatus = "REQUESTED";
      const auditNote = `[SISTEM ${new Date().toISOString()}] Rekening diperbarui oleh buyer setelah disetujui (Sebelumnya: ${refund.bankName || "-"} ${refund.accountNumber || "-"} a.n ${refund.accountHolderName || "-"}). Status dikembalikan ke REQUESTED untuk verifikasi ulang admin sebelum transfer.`;
      updatedNotes = updatedNotes ? `${auditNote}\n${updatedNotes}` : auditNote;
    }

    const updated = await tx.tripRefund.update({
      where: { id: refund.id },
      data: {
        bankName,
        accountNumber,
        accountHolderName,
        status: nextStatus,
        approvedAmount: nextStatus === "REQUESTED" ? null : refund.approvedAmount,
        approvedById: nextStatus === "REQUESTED" ? null : refund.approvedById,
        approvedAt: nextStatus === "REQUESTED" ? null : refund.approvedAt,
        adminNotes: updatedNotes || null,
      },
    });

    return {
      success: true,
      message:
        nextStatus === "REQUESTED" && refund.status === "APPROVED"
          ? "Rekening bank berhasil diperbarui. Pengajuan refund akan diverifikasi ulang oleh admin."
          : "Informasi rekening bank berhasil disimpan.",
      refund: updated,
    };
  });
}

export interface GetAdminTripRefundsQuery {
  status?: string;
  search?: string;
  page?: number;
  perPage?: number;
}

export async function getAdminTripRefunds(query: GetAdminTripRefundsQuery = {}) {
  const page = Math.max(1, query.page || 1);
  const perPage = Math.min(100, Math.max(1, query.perPage || 20));

  const where: Prisma.TripRefundWhereInput = {};

  if (query.status && query.status !== "ALL") {
    where.status = query.status as Prisma.EnumTripRefundStatusFilter["equals"];
  }

  if (query.search?.trim()) {
    const s = query.search.trim();
    where.OR = [
      { booking: { orderNumber: { contains: s, mode: "insensitive" } } },
      { booking: { customerName: { contains: s, mode: "insensitive" } } },
      { booking: { customerEmail: { contains: s, mode: "insensitive" } } },
      { accountHolderName: { contains: s, mode: "insensitive" } },
      { accountNumber: { contains: s, mode: "insensitive" } },
      { bankName: { contains: s, mode: "insensitive" } },
    ];
  }

  const [total, refunds, groupedCounts] = await Promise.all([
    prisma.tripRefund.count({ where }),
    prisma.tripRefund.findMany({
      where,
      skip: (page - 1) * perPage,
      take: perPage,
      orderBy: { createdAt: "desc" },
      include: {
        booking: {
          select: {
            id: true,
            orderNumber: true,
            customerName: true,
            customerEmail: true,
            customerPhone: true,
            totalParticipants: true,
            totalAmount: true,
            paidAmount: true,
            status: true,
            paymentStatus: true,
            tripTitleSnapshot: true,
            departureDateSnapshot: true,
            returnDateSnapshot: true,
            trip: {
              select: {
                id: true,
                title: true,
                slug: true,
                coverImage: true,
              },
            },
            buyer: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        payment: {
          select: {
            id: true,
            midtransOrderId: true,
            amount: true,
            paymentMethod: true,
            paidAt: true,
          },
        },
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        approvedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        rejectedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        processedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.tripRefund.groupBy({
      by: ["status"],
      _count: {
        _all: true,
      },
    }),
  ]);

  const counts = {
    all: 0,
    requested: 0,
    approved: 0,
    processed: 0,
    rejected: 0,
  };

  for (const row of groupedCounts) {
    const countVal = row._count._all;
    counts.all += countVal;
    if (row.status === "REQUESTED") counts.requested = countVal;
    else if (row.status === "APPROVED") counts.approved = countVal;
    else if (row.status === "PROCESSED") counts.processed = countVal;
    else if (row.status === "REJECTED") counts.rejected = countVal;
  }

  return {
    refunds,
    pagination: {
      page,
      perPage,
      total,
      totalPages: Math.ceil(total / perPage),
    },
    counts,
  };
}

// =============================================================================
// 4. Admin Last-Minute Approval Workflow
// =============================================================================

export async function reviewLastMinuteBooking(
  adminId: string,
  input: TripBookingApprovalInput
) {
  return await prisma.$transaction(async (tx) => {
    // SEC-02: Row lock on TripBooking to serialize concurrent approval and cron cleanup
    await tx.$queryRaw`SELECT id FROM "TripBooking" WHERE id = ${input.bookingId} FOR UPDATE;`;

    const booking = await tx.tripBooking.findUnique({
      where: { id: input.bookingId },
      include: {
        schedule: true,
      },
    });

    if (!booking) {
      throw new Error("Pemesanan tidak ditemukan");
    }

    if (booking.status !== "PENDING_PAYMENT") {
      throw new Error(
        `Pemesanan tidak dapat diproses karena status pesanan saat ini adalah: ${booking.status}`
      );
    }

    if (booking.approvalStatus !== "PENDING") {
      throw new Error(
        `Pemesanan ini tidak memerlukan persetujuan atau status persetujuan sudah: ${booking.approvalStatus}`
      );
    }

    const now = new Date();

    if (input.action === "APPROVED") {
      // SEC-02: Validate that trip departure has not started and approval window has not expired
      const departureTime = new Date(booking.schedule.departureDate).getTime();
      if (now.getTime() >= departureTime) {
        throw new Error(
          "Persetujuan ditolak karena jadwal keberangkatan trip telah berlalu atau sedang dimulai."
        );
      }

      if (
        !booking.approvalExpiresAt ||
        now.getTime() >= new Date(booking.approvalExpiresAt).getTime()
      ) {
        throw new Error(
          "Batas waktu persetujuan pesanan ini telah kedaluwarsa."
        );
      }

      if (booking.seatsHeld <= 0) {
        throw new Error(
          "Persetujuan ditolak karena kuota pemesanan ini sudah tidak tertahan atau dilepaskan."
        );
      }

      // Approve booking, allow buyer to proceed to payment (60 min payment window, capped at departure)
      const maxPaymentTime = now.getTime() + 60 * 60 * 1000;
      const reservationExpiresAt = new Date(Math.min(departureTime, maxPaymentTime));

      const updated = await tx.tripBooking.update({
        where: { id: booking.id },
        data: {
          approvalStatus: "APPROVED",
          approvedAt: now,
          approvedById: adminId,
          reservationExpiresAt,
        },
      });

      return {
        booking: updated,
        message: "Pemesanan disetujui. Pembeli sekarang dapat melanjutkan pembayaran.",
      };
    } else {
      // REJECTED: release held quota immediately
      if (booking.seatsHeld > 0) {
        await tx.$queryRaw`SELECT id FROM "TripSchedule" WHERE id = ${booking.scheduleId} FOR UPDATE;`;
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
        // Row lock on TripBooking to serialize against concurrent approval
        await tx.$queryRaw`SELECT id FROM "TripBooking" WHERE id = ${b.id} FOR UPDATE;`;

        // Re-read booking within transaction to ensure idempotency and prevent double decrements
        const currentBooking = await tx.tripBooking.findUnique({
          where: { id: b.id },
          select: { id: true, status: true, seatsHeld: true, reservationExpiresAt: true },
        });

        if (
          !currentBooking ||
          currentBooking.status !== "PENDING_PAYMENT" ||
          currentBooking.seatsHeld <= 0 ||
          (currentBooking.reservationExpiresAt && currentBooking.reservationExpiresAt.getTime() > now.getTime())
        ) {
          return;
        }

        const seatsToRelease = currentBooking.seatsHeld;

        await tx.$queryRaw`SELECT id FROM "TripSchedule" WHERE id = ${b.scheduleId} FOR UPDATE;`;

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
    const depTime = new Date(s.departureDate).getTime();
    const cutoffTime = s.bookingCutoffAt
      ? new Date(s.bookingCutoffAt).getTime()
      : calculateH2BookingCutoff(s.departureDate).getTime();
    const isPastCutoff = now.getTime() >= cutoffTime;
    const isDeparted = now.getTime() >= depTime;

    return {
      id: s.id,
      departureDate: s.departureDate.toISOString(),
      returnDate: s.returnDate ? s.returnDate.toISOString() : null,
      maxQuota: s.maxQuota,
      bookedCount: s.bookedCount,
      heldCount: s.heldCount,
      availableSeats: remainingQuota,
      bookingCutoffAt: s.bookingCutoffAt
        ? s.bookingCutoffAt.toISOString()
        : new Date(cutoffTime).toISOString(),
      isPastCutoff,
      allowLastMinute: true,
      requiresApprovalIfLastMinute: true,
      isBookable: remainingQuota > 0 && !isDeparted,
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
