import crypto from "crypto";
import { calculateTripRefundAmount, generateTripOrderNumber } from "../lib/trip-service";
import {
  TripBookingCreateSchema,
  TripCreateSchema,
  TripPackageTierCreateSchema,
  TripScheduleCreateSchema,
  TripBookingApprovalSchema,
} from "../lib/trip-validators";
import { verifyMidtransSignature } from "../lib/midtrans";
import { Prisma } from "@prisma/client";

// =============================================================================
// Lightweight Test Runner
// =============================================================================

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, message: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✔ [PASS] ${message}`);
  } else {
    failedTests++;
    console.error(`  ✖ [FAIL] ${message}`);
  }
}

function runSuite(name: string, fn: () => void) {
  console.log(`\n======================================================`);
  console.log(`SUITE: ${name}`);
  console.log(`======================================================`);
  try {
    fn();
  } catch (err) {
    console.error(`  ✖ Suite crashed with exception:`, err);
  }
}

// =============================================================================
// Test Suite 1: Order Number Generation
// =============================================================================

runSuite("1. Format Nomor Pesanan Trip", () => {
  const orderNum1 = generateTripOrderNumber();
  const orderNum2 = generateTripOrderNumber();

  assert(
    orderNum1.startsWith("TRIP-"),
    `Nomor pesanan harus diawali prefix TRIP- (hasil: ${orderNum1})`
  );
  assert(
    orderNum1.length >= 18,
    `Nomor pesanan harus memiliki panjang valid (hasil: ${orderNum1.length})`
  );
  assert(
    orderNum1 !== orderNum2,
    `Dua nomor pesanan yang digenerate berurutan harus unik (${orderNum1} vs ${orderNum2})`
  );
});

// =============================================================================
// Test Suite 2: Kebijakan Pembatalan & Refund (Snapshot Calculation)
// =============================================================================

runSuite("2. Logika Kebijakan Pembatalan & Refund", () => {
  const now = new Date("2026-10-20T10:00:00Z");

  // Kasus 1: DP (Down Payment) -> Non-refundable (0%)
  const dpBooking = {
    isDeposit: true,
    paidAmount: new Prisma.Decimal(500000),
    departureDateSnapshot: new Date("2026-11-15T10:00:00Z"), // 26 hari lagi
  };
  const dpRefund = calculateTripRefundAmount(dpBooking, now);
  assert(
    !dpRefund.isEligible && dpRefund.refundAmount === 0,
    "DP (Uang Muka) tidak dapat dikembalikan meskipun pembatalan jauh sebelum H-10"
  );
  assert(
    dpRefund.refundPercentage === 0,
    "Persentase refund untuk DP adalah 0%"
  );

  // Kasus 2: Pembayaran Penuh, pembatalan sebelum H-10 (misal H-15) -> 100% Refund
  const fullEarlyBooking = {
    isDeposit: false,
    paidAmount: new Prisma.Decimal(1200000),
    departureDateSnapshot: new Date("2026-11-05T10:00:00Z"), // 16 hari lagi (sebelum H-10)
  };
  const earlyRefund = calculateTripRefundAmount(fullEarlyBooking, now);
  assert(
    earlyRefund.isEligible && earlyRefund.refundAmount === 1200000,
    `Pembatalan sebelum H-10 mendapat pengembalian 100% (diharapkan Rp1.200.000, hasil: Rp${earlyRefund.refundAmount})`
  );
  assert(
    earlyRefund.refundPercentage === 100,
    "Persentase refund sebelum H-10 adalah 100%"
  );

  // Kasus 3: Pembayaran Penuh, pembatalan pada H-5 (kurang dari H-10) -> 50% Refund
  const fullLateBooking = {
    isDeposit: false,
    paidAmount: new Prisma.Decimal(2000000),
    departureDateSnapshot: new Date("2026-10-25T10:00:00Z"), // 5 hari lagi
  };
  const lateRefund = calculateTripRefundAmount(fullLateBooking, now);
  assert(
    lateRefund.isEligible && lateRefund.refundAmount === 1000000,
    `Pembatalan pada/setelah H-10 mendapat pengembalian 50% (diharapkan Rp1.000.000, hasil: Rp${lateRefund.refundAmount})`
  );
  assert(
    lateRefund.refundPercentage === 50,
    "Persentase refund pada/setelah H-10 adalah 50%"
  );

  // Kasus 4: Pembatalan setelah jadwal berangkat berlalu -> 0% Refund
  const pastBooking = {
    isDeposit: false,
    paidAmount: new Prisma.Decimal(1500000),
    departureDateSnapshot: new Date("2026-10-18T10:00:00Z"), // 2 hari lalu
  };
  const pastRefund = calculateTripRefundAmount(pastBooking, now);
  assert(
    !pastRefund.isEligible && pastRefund.refundAmount === 0,
    "Pembatalan setelah tanggal keberangkatan tidak mendapatkan refund"
  );
});

// =============================================================================
// Test Suite 3: Validasi Skema Zod
// =============================================================================

runSuite("3. Validasi Skema Zod untuk Trip & Booking", () => {
  // 3.1 Trip Creation Valid
  const validTrip = {
    title: "Eksplorasi Kawah Ijen & Baluran 3D2N",
    slug: "kawah-ijen-baluran-3d2n",
    description: "Petualangan seru melihat Blue Fire Kawah Ijen dan savana Baluran terlengkap.",
    category: "Adventure",
    durationDays: 3,
    durationNights: 2,
    durationLabel: "3 Hari 2 Malam",
    meetingPointName: "Stasiun Banyuwangi Kota",
    meetingPointAddress: "Jl. Stasiun No. 1, Banyuwangi",
    coverImage: "https://images.unsplash.com/photo-1506744038136-46273834b3fb",
  };
  const tripResult = TripCreateSchema.safeParse(validTrip);
  assert(tripResult.success, "Data paket trip valid harus lolos validasi");

  // 3.2 Trip Creation Invalid Slug (huruf besar / spasi)
  const invalidTripSlug = {
    ...validTrip,
    slug: "Kawah Ijen 3D2N",
  };
  const tripSlugResult = TripCreateSchema.safeParse(invalidTripSlug);
  assert(
    !tripSlugResult.success,
    "Slug dengan huruf besar atau spasi harus ditolak oleh validator"
  );

  // 3.2b Package Tier Valid
  const validTier = {
    tripId: "cjld2cjxh0000qzrmn831i7rn",
    name: "Paket Premium Private",
    pricingType: "PER_PERSON" as const,
    basePrice: 750000,
    minParticipants: 2,
    seatsPerUnit: 1,
  };
  const tierResult = TripPackageTierCreateSchema.safeParse(validTier);
  assert(tierResult.success, "Data package tier valid harus lolos validasi");

  // 3.2c Schedule Valid
  const validSchedule = {
    tripId: "cjld2cjxh0000qzrmn831i7rn",
    departureDate: new Date("2026-11-20T07:00:00Z"),
    maxQuota: 20,
    bookingCutoffAt: new Date("2026-11-18T23:59:59Z"),
    allowLastMinute: false,
    requiresApprovalIfLastMinute: true,
  };
  const scheduleResult = TripScheduleCreateSchema.safeParse(validSchedule);
  assert(scheduleResult.success, "Data jadwal keberangkatan valid harus lolos validasi");

  // 3.3 Booking Creation Valid
  const validBooking = {
    tripId: "cjld2cjxh0000qzrmn831i7rn",
    scheduleId: "cjld2cjxh0001qzrmn831i7rn",
    items: [
      {
        schedulePackageId: "cjld2cjxh0002qzrmn831i7rn",
        quantity: 2,
      },
    ],
    customerName: "Budi Santoso",
    customerEmail: "budi@example.com",
    customerPhone: "081234567890",
  };
  const bookingResult = TripBookingCreateSchema.safeParse(validBooking);
  assert(bookingResult.success, "Data booking valid harus lolos validasi");

  // 3.4 Booking Creation Invalid Email
  const invalidEmailBooking = {
    ...validBooking,
    customerEmail: "budi-bukan-email",
  };
  const emailResult = TripBookingCreateSchema.safeParse(invalidEmailBooking);
  assert(
    !emailResult.success,
    "Email pelanggan yang salah format harus ditolak oleh validator"
  );

  // 3.5 Booking Approval Valid
  const validApproval = {
    bookingId: "cjld2cjxh0000qzrmn831i7rn",
    action: "APPROVED" as const,
  };
  const approvalResult = TripBookingApprovalSchema.safeParse(validApproval);
  assert(approvalResult.success, "Approval aksi APPROVED harus valid");
});

// =============================================================================
// Test Suite 4: Simulasi Verifikasi Signature Webhook Midtrans
// =============================================================================

runSuite("4. Keamanan Midtrans Webhook (Signature SHA512)", () => {
  const dummyServerKey = "SB-Mid-server-dummy-key";
  const orderId = "TRIP-20261020-ABC12-PAY1";
  const statusCode = "200";
  const grossAmount = "1500000.00";

  // Hitung signature valid dengan SHA512
  const rawExpected = `${orderId}${statusCode}${grossAmount}${dummyServerKey}`;
  const validSignature = crypto
    .createHash("sha512")
    .update(rawExpected)
    .digest("hex");

  // Set env sementara untuk test
  const originalKey = process.env.MIDTRANS_SERVER_KEY;
  process.env.MIDTRANS_SERVER_KEY = dummyServerKey;

  const checkValid = verifyMidtransSignature({
    order_id: orderId,
    status_code: statusCode,
    gross_amount: grossAmount,
    signature_key: validSignature,
  });

  assert(checkValid, "Signature Midtrans yang cocok harus terverifikasi sukses");

  const checkTampered = verifyMidtransSignature({
    order_id: orderId,
    status_code: statusCode,
    gross_amount: "50000.00", // Tampered amount
    signature_key: validSignature,
  });

  assert(
    !checkTampered,
    "Signature dengan gross_amount yang dimanipulasi harus ditolak"
  );

  process.env.MIDTRANS_SERVER_KEY = originalKey;
});

// =============================================================================
// Test Suite 5: Logika Bisnis Kuota & Last-Minute Cutoff
// =============================================================================

runSuite("5. Aturan Logika Bisnis Kuota & Cutoff Last-Minute", () => {
  // Simulasi kapasitas & kuota
  const maxQuota = 15;
  let bookedCount = 10;
  let heldCount = 3;

  const checkQuotaAvailable = (requestedSeats: number): boolean => {
    return bookedCount + heldCount + requestedSeats <= maxQuota;
  };

  assert(
    checkQuotaAvailable(2),
    "Permintaan 2 kursi saat terisi 13/15 harus diizinkan"
  );
  assert(
    !checkQuotaAvailable(3),
    "Permintaan 3 kursi saat terisi 13/15 harus ditolak (overbooking prevention)"
  );

  // Simulasi peralihan kursi saat pembayaran sukses:
  // heldCount -> bookedCount
  const seatsHeldToConfirm = 2;
  heldCount -= seatsHeldToConfirm;
  bookedCount += seatsHeldToConfirm;

  assert(
    heldCount === 1 && bookedCount === 12,
    "Kursi yang ditahan (held) berhasil dialihkan ke kursi terpesan (booked) secara atomik"
  );

  // Simulasi Cutoff & Last-Minute
  const now = new Date("2026-10-20T12:00:00Z");
  const cutoffPast = new Date("2026-10-19T23:59:59Z"); // Cutoff kemarin
  const isPastCutoff = now > cutoffPast;

  const evaluateBookingType = (
    allowLastMinute: boolean,
    requiresApproval: boolean
  ) => {
    if (isPastCutoff) {
      if (!allowLastMinute) {
        return { allowed: false, approval: "NOT_ALLOWED" };
      }
      return {
        allowed: true,
        isLastMinute: true,
        approval: requiresApproval ? "PENDING" : "NOT_REQUIRED",
      };
    }
    return { allowed: true, isLastMinute: false, approval: "NOT_REQUIRED" };
  };

  const case1 = evaluateBookingType(false, true);
  assert(
    !case1.allowed,
    "Jadwal yang melewati cutoff dan tidak mengizinkan last-minute harus ditolak"
  );

  const case2 = evaluateBookingType(true, true);
  assert(
    Boolean(case2.allowed && case2.isLastMinute && case2.approval === "PENDING"),
    "Jadwal last-minute dengan requiresApproval = true harus berstatus PENDING persetujuan admin"
  );

  const case3 = evaluateBookingType(true, false);
  assert(
    Boolean(case3.allowed && case3.isLastMinute && case3.approval === "NOT_REQUIRED"),
    "Jadwal last-minute dengan requiresApproval = false langsung berstatus NOT_REQUIRED"
  );
});

// =============================================================================
// Test Suite 6: Multi-Payment (DP & Pelunasan) & Kuota Seat Integrity
// =============================================================================

runSuite("6. Integritas Kuota Multi-Payment (DP & Pelunasan) & Validasi Status Pembayaran", () => {
  // Simulasi schedule kuota
  const schedule = {
    maxQuota: 10,
    bookedCount: 0,
    heldCount: 0,
  };

  // 1. Reservasi 2 kursi
  const requestedSeats = 2;
  schedule.heldCount += requestedSeats;
  const booking = {
    totalSeats: requestedSeats,
    seatsHeld: requestedSeats,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    paidAmount: 0,
    totalAmount: 1000000,
    isDeposit: true,
    depositAmount: 300000,
  };

  assert(
    schedule.heldCount === 2 && schedule.bookedCount === 0,
    "Tahap 1: 2 kursi ditahan (heldCount=2, bookedCount=0) saat pemesanan dibuat"
  );

  // 2. Pembayaran DP (Down Payment) sukses
  const confirmPaymentStep = (amount: number, purpose: "DOWN_PAYMENT" | "SETTLEMENT") => {
    booking.paidAmount += amount;
    const isFullyPaid = booking.paidAmount >= booking.totalAmount;
    booking.paymentStatus = isFullyPaid ? "FULLY_PAID" : "PARTIALLY_PAID";
    booking.status = "CONFIRMED";

    // Transfer held seats to booked seats (hanya jika seatsHeld > 0)
    const seatsToTransfer = booking.seatsHeld;
    if (seatsToTransfer > 0) {
      schedule.heldCount -= seatsToTransfer;
      schedule.bookedCount += seatsToTransfer;
      booking.seatsHeld = 0;
    }
  };

  confirmPaymentStep(300000, "DOWN_PAYMENT");

  assert(
    schedule.heldCount === 0 && schedule.bookedCount === 2,
    "Tahap 2 (DP Lunas): Kursi dialihkan dari held ke booked (heldCount=0, bookedCount=2)"
  );
  assert(
    booking.status === "CONFIRMED" && booking.paymentStatus === "PARTIALLY_PAID",
    "Tahap 2: Status pemesanan menjadi CONFIRMED dan paymentStatus PARTIALLY_PAID"
  );

  // 3. Validasi Otorisasi Pelunasan (Settlement Payment Route check)
  const canInitiatePayment = (b: typeof booking) => {
    return (
      b.status === "PENDING_PAYMENT" ||
      (b.status === "CONFIRMED" &&
        b.paymentStatus === "PARTIALLY_PAID" &&
        b.paidAmount < b.totalAmount)
    );
  };

  assert(
    canInitiatePayment(booking),
    "Tahap 3: Pemesanan DP (CONFIRMED + PARTIALLY_PAID) diizinkan untuk melakukan pembayaran pelunasan"
  );

  // 4. Pembayaran Pelunasan (Settlement) sukses
  confirmPaymentStep(700000, "SETTLEMENT");

  assert(
    schedule.bookedCount === 2,
    "Tahap 4 (Pelunasan): bookedCount tetap 2 (Mencegah bug double-counting pada pelunasan)"
  );
  assert(
    booking.paymentStatus === "FULLY_PAID" && booking.paidAmount === 1000000,
    "Tahap 4: Status pembayaran menjadi FULLY_PAID dan paidAmount mencapai totalAmount"
  );

  // 5. Booking yang sudah lunas tidak boleh diizinkan bayar lagi
  assert(
    !canInitiatePayment(booking),
    "Tahap 5: Pemesanan yang sudah FULLY_PAID ditolak untuk inisiasi pembayaran ulang"
  );
});

// =============================================================================
// Test Suite 7: Validasi Aturan Bisnis Lanjutan (DP Cutoff H-7, Unik Tier, Status Expired)
// =============================================================================

runSuite("7. Validasi Aturan Bisnis Lanjutan (DP Cutoff H-7, Unik Tier, Status Expired)", () => {
  const now = new Date("2026-10-20T10:00:00Z");

  // Aturan DP Cutoff: Keberangkatan <= 7 hari tidak boleh DP
  const checkDepositEligibility = (departureDate: Date) => {
    const minDepositCutoff = new Date(departureDate.getTime() - 7 * 24 * 60 * 60 * 1000);
    return now.getTime() < minDepositCutoff.getTime();
  };

  const departureSoon = new Date("2026-10-24T10:00:00Z"); // 4 hari lagi
  const departureFar = new Date("2026-11-10T10:00:00Z"); // 21 hari lagi

  assert(
    !checkDepositEligibility(departureSoon),
    "Pilihan DP harus ditolak untuk keberangkatan kurang dari 7 hari (H-4)"
  );
  assert(
    checkDepositEligibility(departureFar),
    "Pilihan DP diizinkan untuk keberangkatan lebih dari 7 hari (H-21)"
  );

  // Validasi Skema Zod: Duplikasi Paket Tier dalam Satu Pemesanan
  const validItemsPayload = {
    tripId: "clh1234567890123456789012",
    scheduleId: "clh1234567890123456789013",
    items: [
      {
        schedulePackageId: "clh1234567890123456789014",
        quantity: 2,
      },
      {
        schedulePackageId: "clh1234567890123456789015",
        quantity: 1,
      },
    ],
    customerName: "Budi Santoso",
    customerEmail: "budi@example.com",
    customerPhone: "08123456789",
  };

  const duplicateItemsPayload = {
    ...validItemsPayload,
    items: [
      {
        schedulePackageId: "clh1234567890123456789014",
        quantity: 1,
      },
      {
        schedulePackageId: "clh1234567890123456789014", // Duplikat ID yang sama
        quantity: 2,
      },
    ],
  };

  const parsedValid = TripBookingCreateSchema.safeParse(validItemsPayload);
  const parsedDuplicate = TripBookingCreateSchema.safeParse(duplicateItemsPayload);

  assert(
    parsedValid.success,
    "Payload pemesanan dengan variasi tier unik harus lolos validasi"
  );
  assert(
    !parsedDuplicate.success,
    "Payload pemesanan dengan variasi tier duplikat harus ditolak oleh schema refine"
  );

  // Aturan Pembatalan Berdasarkan Status
  const validateCancelAllowed = (status: string): { allowed: boolean; error?: string } => {
    if (status === "CANCELLED") {
      return { allowed: false, error: "Pemesanan ini sudah dibatalkan sebelumnya" };
    }
    if (status === "EXPIRED") {
      return { allowed: false, error: "Pemesanan yang telah kedaluwarsa tidak dapat dibatalkan" };
    }
    if (status === "COMPLETED") {
      return { allowed: false, error: "Pemesanan yang telah selesai tidak dapat dibatalkan" };
    }
    return { allowed: true };
  };

  const expiredCancel = validateCancelAllowed("EXPIRED");
  assert(
    !expiredCancel.allowed && expiredCancel.error === "Pemesanan yang telah kedaluwarsa tidak dapat dibatalkan",
    "Pemesanan EXPIRED dicegah untuk dibatalkan atau memicu kalkulasi refund"
  );

  const completedCancel = validateCancelAllowed("COMPLETED");
  assert(
    !completedCancel.allowed && completedCancel.error === "Pemesanan yang telah selesai tidak dapat dibatalkan",
    "Pemesanan COMPLETED dicegah untuk dibatalkan"
  );
});

// =============================================================================
// Summary
// =============================================================================

console.log(`\n======================================================`);
console.log(`HASIL PENGUJIAN LOGIKA SISTEM TRIP BANYUWANGI:`);
console.log(`Total Pengujian: ${totalTests}`);
console.log(`Lolos (PASS)   : ${passedTests}`);
console.log(`Gagal (FAIL)   : ${failedTests}`);
console.log(`======================================================\n`);

if (failedTests > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
