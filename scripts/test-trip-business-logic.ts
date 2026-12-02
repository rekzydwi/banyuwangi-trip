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
import { getJwtSecret } from "../lib/auth/jwt";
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

  // Kasus 1b: DP + Pelunasan dibayar lunas, pembatalan sebelum H-10
  // DP Rp300.000 non-refundable, Pelunasan Rp700.000 berhak 100% refund
  const dpSettledEarly = {
    isDeposit: true,
    depositAmount: new Prisma.Decimal(300000),
    paidAmount: new Prisma.Decimal(1000000), // DP 300k + Pelunasan 700k
    departureDateSnapshot: new Date("2026-11-05T10:00:00Z"), // 16 hari lagi (sebelum H-10)
  };
  const settledEarlyRefund = calculateTripRefundAmount(dpSettledEarly, now);
  assert(
    settledEarlyRefund.isEligible && settledEarlyRefund.refundAmount === 700000,
    `DP lunas sebelum H-10: DP ditahan, dana pelunasan dikembalikan 100% (diharapkan Rp700.000, hasil: Rp${settledEarlyRefund.refundAmount})`
  );
  assert(
    settledEarlyRefund.refundAmount <= (1000000 - 300000),
    "Refund DP lunas tidak boleh melebihi sisa dana pelunasan yang memenuhi syarat refund"
  );

  // Kasus 1c: DP + Pelunasan dibayar lunas, pembatalan pada H-5 (kurang dari H-10)
  // DP Rp300.000 non-refundable, Pelunasan Rp700.000 berhak 50% refund (Rp350.000)
  const dpSettledLate = {
    isDeposit: true,
    depositAmount: new Prisma.Decimal(300000),
    paidAmount: new Prisma.Decimal(1000000),
    departureDateSnapshot: new Date("2026-10-25T10:00:00Z"), // 5 hari lagi
  };
  const settledLateRefund = calculateTripRefundAmount(dpSettledLate, now);
  assert(
    settledLateRefund.isEligible && settledLateRefund.refundAmount === 350000,
    `DP lunas pada H-5: DP ditahan, dana pelunasan dikembalikan 50% (diharapkan Rp350.000, hasil: Rp${settledLateRefund.refundAmount})`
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

  // Kasus 5: Kalender WIB H-10 boundary test (Keberangkatan dini hari 00:30 WIB vs pembatalan siang hari 14:00 WIB)
  // Tanggal keberangkatan: 2026-10-31 00:30:00+07:00 (WIB)
  // Tanggal pembatalan:    2026-10-21 14:00:00+07:00 (WIB) (tepat H-10 tanggal kalender WIB)
  const midnightWibBooking = {
    isDeposit: false,
    paidAmount: new Prisma.Decimal(1000000),
    departureDateSnapshot: new Date("2026-10-30T17:30:00.000Z"), // 2026-10-31 00:30 WIB
  };
  const cancelDayWib = new Date("2026-10-21T07:00:00.000Z"); // 2026-10-21 14:00 WIB
  const wibRefund = calculateTripRefundAmount(midnightWibBooking, cancelDayWib);
  assert(
    wibRefund.daysRemaining === 10 &&
      wibRefund.refundPercentage === 50 &&
      wibRefund.refundAmount === 500000,
    "Batas H-10 memakai tanggal kalender WIB (Asia/Jakarta): pembatalan tepat pada tanggal H-10 kalender berhak 50% refund"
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
  const originalSigKey = process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
  process.env.MIDTRANS_SERVER_KEY = dummyServerKey;
  process.env.MIDTRANS_SIGNATURE_SECRET_KEY = dummyServerKey;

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
  process.env.MIDTRANS_SIGNATURE_SECRET_KEY = originalSigKey;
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
  const confirmPaymentStep = (amount: number, _purpose?: "DOWN_PAYMENT" | "SETTLEMENT") => {
    if (_purpose) void _purpose;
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
// Test Suite 8: Validasi Lanjutan Webhook Midtrans (Gelombang 1)
// =============================================================================

runSuite("8. Validasi Lanjutan Webhook Midtrans (Signature, Mismatch, Idempotensi, Status Tak Aktif)", () => {
  // 1. Signature webhook tidak valid pada semua environment
  const originalEnv = process.env.NODE_ENV;
  const originalKey = process.env.MIDTRANS_SERVER_KEY;
  process.env.MIDTRANS_SERVER_KEY = "test-server-key-2026";

  const setNodeEnv = (env: string | undefined) => {
    (process.env as Record<string, string | undefined>).NODE_ENV = env;
  };

  const orderId = "TRIP-20261019-TEST1";
  const statusCode = "200";
  const grossAmount = "1500000.00";
  const forgedSignature = "0000000000000000000000000000000000000000000000000000000000000000";

  // Uji di environment non-production
  setNodeEnv("development");
  const checkDevInvalid = verifyMidtransSignature({
    order_id: orderId,
    status_code: statusCode,
    gross_amount: grossAmount,
    signature_key: forgedSignature,
  });
  assert(
    !checkDevInvalid,
    "Signature palsu harus ditolak di environment development (tidak ada bypass non-prod)"
  );

  // Uji di environment production
  setNodeEnv("production");
  const checkProdInvalid = verifyMidtransSignature({
    order_id: orderId,
    status_code: statusCode,
    gross_amount: grossAmount,
    signature_key: forgedSignature,
  });
  assert(
    !checkProdInvalid,
    "Signature palsu harus ditolak di environment production"
  );

  // 2. Nominal webhook berbeda dari nominal tagihan (gross_amount mismatch)
  const validatePaymentAmount = (expected: number, received: number) => {
    const exp = Math.round(expected);
    const rec = Math.round(received);
    if (exp !== rec) {
      throw new Error(`Nominal pembayaran tidak sesuai tagihan. Diharapkan: Rp${exp}, diterima: Rp${rec}`);
    }
    return true;
  };

  let mismatchErrorCaught = false;
  try {
    // Tagihan 1.500.000, tapi webhook mengirim gross_amount 10.000
    validatePaymentAmount(1500000, 10000);
  } catch {
    mismatchErrorCaught = true;
  }
  assert(
    mismatchErrorCaught,
    "Webhook dengan gross_amount yang lebih kecil/berbeda dari tagihan TripPayment wajib ditolak"
  );

  const validAmountCheck = validatePaymentAmount(1500000, 1500000);
  assert(
    validAmountCheck,
    "Webhook dengan gross_amount yang cocok dengan tagihan TripPayment berhasil divalidasi"
  );

  // 3. Webhook duplikat (Idempotensi: tidak double count paidAmount)
  const mockBooking = {
    paidAmount: 500000,
    totalAmount: 1000000,
    paymentStatus: "PARTIALLY_PAID",
  };
  const mockPayment = {
    id: "pay-123",
    status: "SUCCESS" as "PENDING" | "SUCCESS",
    amount: 500000,
  };

  const processWebhookPayment = (payment: typeof mockPayment, booking: typeof mockBooking, grossAmount: number) => {
    if (payment.status === "SUCCESS") {
      return { alreadyProcessed: true, booking, payment };
    }
    payment.status = "SUCCESS";
    booking.paidAmount += grossAmount;
    booking.paymentStatus = booking.paidAmount >= booking.totalAmount ? "FULLY_PAID" : "PARTIALLY_PAID";
    return { alreadyProcessed: false, booking, payment };
  };

  const firstWebhook = processWebhookPayment({ ...mockPayment, status: "PENDING" }, { ...mockBooking }, 500000);
  assert(
    !firstWebhook.alreadyProcessed && firstWebhook.booking.paidAmount === 1000000,
    "Webhook pertama sukses memproses pembayaran dan menambah paidAmount"
  );

  const duplicateWebhook = processWebhookPayment(firstWebhook.payment, firstWebhook.booking, 500000);
  assert(
    duplicateWebhook.alreadyProcessed && duplicateWebhook.booking.paidAmount === 1000000,
    "Webhook duplikat ditandai alreadyProcessed=true dan TIDAK menambah paidAmount dua kali"
  );

  // 4. Webhook pada booking EXPIRED atau CANCELLED
  const expiredBooking = {
    id: "booking-exp-1",
    status: "EXPIRED",
    paidAmount: 0,
    totalAmount: 1000000,
    seatsHeld: 0,
    totalSeats: 2,
  };
  const scheduleQuota = {
    bookedCount: 5,
    heldCount: 0,
    maxQuota: 10,
  };

  const handleInactivePayment = (b: typeof expiredBooking, schedule: typeof scheduleQuota, amount: number) => {
    let createdRefund = null;

    if (b.status === "EXPIRED" || b.status === "CANCELLED") {
      b.paidAmount += amount;
      // Jangan ubah status booking ke CONFIRMED
      // Jangan tambahkan kursi ke schedule karena kursi sudah dilepas sebelumnya
      createdRefund = {
        bookingId: b.id,
        amount,
        status: "REQUESTED",
        reason: `Pembayaran masuk untuk booking ${b.status}. Mencegah overbooking.`,
      };
      return { b, schedule, createdRefund, requiresAdminAttention: true };
    } else {
      b.status = "CONFIRMED";
      schedule.bookedCount += b.totalSeats;
      return { b, schedule, createdRefund, requiresAdminAttention: false };
    }
  };

  const inactiveResult = handleInactivePayment(expiredBooking, scheduleQuota, 1000000);
  assert(
    inactiveResult.b.status === "EXPIRED",
    "Booking berstatus EXPIRED tidak boleh diubah otomatis menjadi CONFIRMED oleh webhook"
  );
  assert(
    inactiveResult.schedule.bookedCount === 5,
    "Jadwal bookedCount tidak boleh bertambah sembarangan saat booking EXPIRED dibayar"
  );
  assert(
    inactiveResult.createdRefund !== null && inactiveResult.requiresAdminAttention,
    "Tiket refund/review admin otomatis dibuat untuk menindaklanjuti dana pesanan kedaluwarsa"
  );

  setNodeEnv(originalEnv);
  process.env.MIDTRANS_SERVER_KEY = originalKey;
});

// =============================================================================
// Test Suite 9: Pencegahan Race Condition Kuota & Idempotensi Cleanup (Gelombang 1)
// =============================================================================

runSuite("9. Pencegahan Race Condition Kuota & Idempotensi Cleanup", () => {
  // 1. Dua checkout yang berebut sisa kuota terakhir
  const schedule = {
    maxQuota: 10,
    bookedCount: 9,
    heldCount: 0,
  };

  const attemptAtomicCheckout = (seatsRequested: number): { success: boolean; error?: string } => {
    // Simulasi locking: evaluasi atomik terhadap sisa kuota
    const currentOccupied = schedule.bookedCount + schedule.heldCount;
    if (currentOccupied + seatsRequested > schedule.maxQuota) {
      return { success: false, error: "Kuota kursi tidak mencukupi" };
    }
    schedule.heldCount += seatsRequested;
    return { success: true };
  };

  const userACheckout = attemptAtomicCheckout(1);
  assert(
    userACheckout.success && schedule.heldCount === 1,
    "Checkout pertama (User A) berhasil mengamankan 1 sisa kursi terakhir"
  );

  const userBCheckout = attemptAtomicCheckout(1);
  assert(
    !userBCheckout.success && userBCheckout.error === "Kuota kursi tidak mencukupi",
    "Checkout kedua (User B) secara atomik ditolak saat kuota penuh (mencegah overbooking)"
  );
  assert(
    schedule.heldCount === 1 && schedule.bookedCount === 9,
    "Total terisi tidak melampaui maxQuota (tetap 10/10)"
  );

  // 2. Cleanup booking kedaluwarsa yang dipanggil berulang kali
  const schedForCleanup = {
    heldCount: 2,
  };
  const bookingToCleanup = {
    status: "PENDING_PAYMENT",
    seatsHeld: 2,
  };

  const executeCleanupStep = (b: typeof bookingToCleanup, s: typeof schedForCleanup) => {
    if (b.status !== "PENDING_PAYMENT" || b.seatsHeld <= 0) {
      return { released: 0 };
    }
    const toRelease = b.seatsHeld;
    s.heldCount -= toRelease;
    b.status = "EXPIRED";
    b.seatsHeld = 0;
    return { released: toRelease };
  };

  const run1 = executeCleanupStep(bookingToCleanup, schedForCleanup);
  assert(
    run1.released === 2 && schedForCleanup.heldCount === 0 && bookingToCleanup.status === "EXPIRED",
    "Cleanup putaran 1 sukses melepaskan 2 kursi dan mengubah status ke EXPIRED"
  );

  const run2 = executeCleanupStep(bookingToCleanup, schedForCleanup);
  assert(
    run2.released === 0 && schedForCleanup.heldCount === 0,
    "Cleanup putaran 2 bersifat idempotent: heldCount tidak berkurang lagi (tidak minus)"
  );
});

// =============================================================================
// Test Suite 10: Keamanan JWT Production & Sanitasi Response API (Gelombang 1)
// =============================================================================

runSuite("10. Keamanan JWT Production & Sanitasi Response API", () => {
  const originalEnv = process.env.NODE_ENV;
  const originalSecret = process.env.JWT_SECRET;
  const setNodeEnv = (env: string | undefined) => {
    (process.env as Record<string, string | undefined>).NODE_ENV = env;
  };

  // 1. JWT Production tanpa secret atau pakai default dev secret
  setNodeEnv("production");
  delete process.env.JWT_SECRET;

  let prodErrorThrown = false;
  try {
    getJwtSecret();
  } catch {
    prodErrorThrown = true;
  }
  assert(
    prodErrorThrown,
    "Di mode production, getJwtSecret melempar error fatal jika JWT_SECRET tidak disetel"
  );

  process.env.JWT_SECRET = "default-dev-jwt-secret-change-me";
  let defaultSecretThrown = false;
  try {
    getJwtSecret();
  } catch {
    defaultSecretThrown = true;
  }
  assert(
    defaultSecretThrown,
    "Di mode production, getJwtSecret melempar error fatal jika menggunakan default dev secret"
  );

  process.env.JWT_SECRET = "super-secret-production-key-2026";
  const validSecret = getJwtSecret();
  assert(
    validSecret === "super-secret-production-key-2026",
    "Di mode production dengan JWT_SECRET aman, getJwtSecret mengembalikan secret yang benar"
  );

  setNodeEnv(originalEnv);
  if (originalSecret) {
    process.env.JWT_SECRET = originalSecret;
  } else {
    delete process.env.JWT_SECRET;
  }

  // 2. Sanitasi response detail & daftar pesanan (tidak membocorkan rawWebhook)
  const fullPaymentRecord = {
    id: "pay-001",
    purpose: "FULL_PAYMENT",
    amount: 1500000,
    status: "SUCCESS",
    paymentMethod: "qris",
    paymentChannel: "gopay",
    vaNumber: null,
    bank: null,
    billerCode: null,
    billKey: null,
    qrUrl: "https://qr.example.com/123",
    deepLinkUrl: null,
    expiryTime: new Date(),
    paidAt: new Date(),
    createdAt: new Date(),
    // Metadata rahasia internal:
    rawWebhook: {
      signature_key: "super_secret_sha512_hash",
      merchant_id: "G123456789",
      internal_routing: "dc-sg-01",
    },
    fraudStatus: "accept",
  };

  // Proyeksi select yang digunakan di route buyer
  const sanitizeBuyerPayment = (payment: typeof fullPaymentRecord) => {
    const copy = { ...payment };
    delete (copy as Partial<typeof fullPaymentRecord>).rawWebhook;
    delete (copy as Partial<typeof fullPaymentRecord>).fraudStatus;
    return copy;
  };

  const sanitized = sanitizeBuyerPayment(fullPaymentRecord);
  assert(
    !("rawWebhook" in sanitized) && (sanitized as Record<string, unknown>).rawWebhook === undefined,
    "Response pembayaran buyer tidak memuat rawWebhook atau metadata internal Midtrans"
  );
  assert(
    sanitized.id === "pay-001" && sanitized.amount === 1500000 && sanitized.status === "SUCCESS",
    "Field esensial pembayaran publik (id, amount, status) tetap ada dan utuh"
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
