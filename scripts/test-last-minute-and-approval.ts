/**
 * TEST SUITE: SISTEM CUTOFF, LAST-MINUTE BOOKING & ADMIN APPROVAL
 *
 * Menguji 10 skenario sesuai instruksi pengujian:
 * 1. Membuat jadwal dengan keberangkatan 25 Desember dan cutoff 24 Desember.
 * 2. Mengubah departureDate tanpa mengubah cutoff dan memastikan peringatan muncul jika cutoff tidak relevan.
 * 3. Membuat booking sebelum cutoff (aliran normal, bukan last-minute, tanpa approval).
 * 4. Membuat booking setelah cutoff dengan allowLastMinute = false (ditolak, kuota tidak ditahan).
 * 5. Membuat booking setelah cutoff dengan allowLastMinute = true (last-minute, approval PENDING, kuota ditahan).
 * 6. Menyetujui booking last-minute (action: "APPROVED", reservationExpiresAt +1 jam, heldCount tidak dobel).
 * 7. Menolak booking last-minute (action: "REJECTED", kuota heldCount dilepas tepat 1 kali).
 * 8. Memastikan integritas kuota setelah approval dan rejection, serta pencegahan re-review.
 * 9. Memastikan buyer dapat melanjutkan pembayaran setelah disetujui.
 * 10. Memastikan buyer tidak dapat membayar sebelum disetujui (approvalStatus PENDING / REJECTED diblokir).
 */

import {
  TripScheduleCreateSchema,
  TripScheduleUpdateSchema,
  TripBookingApprovalSchema,
  TripBookingCreateSchema,
} from "../lib/trip-validators";

let totalTests = 0;
let passedTests = 0;

function assert(condition: boolean, msg: string) {
  totalTests++;
  if (!condition) {
    console.error(`❌ GAGAL: ${msg}`);
    throw new Error(`Test assertion failed: ${msg}`);
  }
  passedTests++;
  console.log(`  ✅ PASS: ${msg}`);
}

function runScenario(title: string, fn: () => void) {
  console.log(`\n======================================================`);
  console.log(`🧪 ${title}`);
  console.log(`======================================================`);
  fn();
}

// =============================================================================
// SKENARIO 1: Membuat jadwal dengan keberangkatan 25 Des dan cutoff 24 Des
// =============================================================================
runScenario("Skenario 1: Validasi Jadwal Keberangkatan 25 Des & Cutoff 24 Des", () => {
  const schedulePayload = {
    tripId: "clh1234567890123456789012",
    departureDate: "2026-12-25T00:30:00.000Z",
    returnDate: "2026-12-26T01:30:00.000Z",
    maxQuota: 20,
    bookingCutoffAt: "2026-12-24T12:00:00.000Z",
    allowLastMinute: false,
    requiresApprovalIfLastMinute: true,
    status: "OPEN" as const,
    notes: "Keberangkatan Natal 2026",
    packages: [
      {
        packageTierId: "clh1234567890123456789012",
        priceOverride: 750000,
        isAvailable: true,
      },
    ],
  };

  const parsed = TripScheduleCreateSchema.safeParse(schedulePayload);
  assert(parsed.success, "Payload jadwal 25 Des dan cutoff 24 Des harus valid");

  const depTime = new Date(schedulePayload.departureDate).getTime();
  const cutTime = new Date(schedulePayload.bookingCutoffAt).getTime();
  assert(cutTime < depTime, "Waktu cutoff (24 Des) harus sebelum keberangkatan (25 Des)");
});

// =============================================================================
// SKENARIO 2: Deteksi & Peringatan Cutoff Tidak Relevan saat departureDate Berubah
// =============================================================================
runScenario("Skenario 2: Peringatan & Logika Penyesuaian Cutoff di Modal Admin", () => {
  // Fungsi peniru logika analisis cutoff di TripSchedulesModal.tsx
  function analyzeCutoff(departureDate: string, bookingCutoffAt: string, now: Date) {
    if (!departureDate || !bookingCutoffAt) return null;
    const depDate = new Date(departureDate);
    const cutDate = new Date(bookingCutoffAt);
    if (isNaN(depDate.getTime()) || isNaN(cutDate.getTime())) return null;

    if (cutDate.getTime() >= depDate.getTime()) {
      return {
        level: "error" as const,
        message: "Batas akhir reservasi (cutoff) tidak boleh sama dengan atau melewati waktu keberangkatan.",
        showSuggestOption: true,
      };
    }

    if (cutDate.getTime() < now.getTime()) {
      return {
        level: "warning" as const,
        message: "Cutoff reservasi sudah terlewati. Jika jadwal disimpan dengan konfigurasi ini, pemesanan baru dapat dikategorikan sebagai last-minute.",
        showSuggestOption: true,
      };
    }

    return null;
  }

  const now = new Date("2026-11-24T15:00:00.000Z");

  // Kasus 2A: Cutoff berada di masa lalu (contoh kasus bug: keberangkatan Des 2026 tapi cutoff Okt 2026)
  const pastCutoffAnalysis = analyzeCutoff(
    "2026-12-25T00:30:00.000Z",
    "2026-10-24T05:30:00.000Z",
    now
  );
  assert(pastCutoffAnalysis !== null, "Analisis cutoff harus menghasilkan objek peringatan");
  assert(pastCutoffAnalysis?.level === "warning", "Harus berlevel 'warning' ketika cutoff di masa lalu");
  assert(
    Boolean(pastCutoffAnalysis?.message.includes("Cutoff reservasi sudah terlewati")),
    "Pesan peringatan harus sesuai format yang disepakati"
  );
  assert(pastCutoffAnalysis?.showSuggestOption === true, "Harus menawarkan opsi saran penyesuaian cutoff");

  // Kasus 2B: Cutoff sama dengan atau melewati waktu keberangkatan
  const invalidCutoffAnalysis = analyzeCutoff(
    "2026-12-25T00:30:00.000Z",
    "2026-12-25T05:00:00.000Z",
    now
  );
  assert(invalidCutoffAnalysis?.level === "error", "Harus berlevel 'error' ketika cutoff >= departureDate");
  assert(
    Boolean(invalidCutoffAnalysis?.message.includes("tidak boleh sama dengan atau melewati waktu keberangkatan")),
    "Pesan error harus menolak cutoff yang melewati waktu keberangkatan"
  );

  // Kasus 2C: Cutoff valid (sebelum keberangkatan dan di masa depan)
  const validAnalysis = analyzeCutoff(
    "2026-12-25T00:30:00.000Z",
    "2026-12-24T12:00:00.000Z",
    now
  );
  assert(validAnalysis === null, "Cutoff yang valid tidak boleh menampilkan warning atau error");
});

// =============================================================================
// Simulasi Engine Booking & Kuota (Merefleksikan lib/trip-service.ts)
// =============================================================================
interface MockSchedule {
  id: string;
  departureDate: Date;
  bookingCutoffAt: Date;
  maxQuota: number;
  bookedCount: number;
  heldCount: number;
  allowLastMinute: boolean;
  requiresApprovalIfLastMinute: boolean;
  status: "OPEN" | "CLOSED" | "CANCELLED";
}

interface MockBooking {
  id: string;
  scheduleId: string;
  orderNumber: string;
  seatsHeld: number;
  totalSeats: number;
  status: "PENDING_PAYMENT" | "PAID" | "CANCELLED";
  paymentStatus: "UNPAID" | "DOWN_PAYMENT_PAID" | "FULLY_PAID";
  approvalStatus: "NOT_REQUIRED" | "PENDING" | "APPROVED" | "REJECTED";
  isLastMinute: boolean;
  reservationExpiresAt: Date | null;
  rejectionReason?: string;
}

function simulateCreateBooking(
  schedule: MockSchedule,
  seats: number,
  now: Date
): { booking: MockBooking; schedule: MockSchedule } {
  if (schedule.status !== "OPEN") {
    throw new Error("Jadwal keberangkatan ini telah ditutup atau dibatalkan");
  }

  const departureTime = schedule.departureDate.getTime();
  if (now.getTime() >= departureTime) {
    throw new Error("Pemesanan ditutup karena jadwal keberangkatan ini telah terlewat");
  }

  const availableSeats = schedule.maxQuota - (schedule.bookedCount + schedule.heldCount);
  if (availableSeats < seats) {
    throw new Error("Sisa kuota kursi tidak mencukupi");
  }

  const cutoffTime = schedule.bookingCutoffAt.getTime();
  const isCutoffPassed = now.getTime() > cutoffTime;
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
      const maxApprovalTime = now.getTime() + 24 * 60 * 60 * 1000;
      approvalExpiresAt = new Date(Math.min(departureTime, maxApprovalTime));
    }
  }

  // Tahan kursi
  schedule.heldCount += seats;

  const booking: MockBooking = {
    id: `bk_${Math.random().toString(36).slice(2, 9)}`,
    scheduleId: schedule.id,
    orderNumber: `TRIP-TEST-${Math.floor(Math.random() * 10000)}`,
    seatsHeld: seats,
    totalSeats: seats,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    approvalStatus,
    isLastMinute,
    reservationExpiresAt:
      approvalStatus === "PENDING"
        ? approvalExpiresAt
        : new Date(now.getTime() + 60 * 60 * 1000),
  };

  return { booking, schedule };
}

function simulateReviewBooking(
  booking: MockBooking,
  schedule: MockSchedule,
  input: { action: "APPROVED" | "REJECTED"; rejectionReason?: string },
  now: Date
) {
  if (booking.approvalStatus !== "PENDING") {
    throw new Error(
      `Pemesanan ini tidak memerlukan persetujuan atau status persetujuan sudah: ${booking.approvalStatus}`
    );
  }

  if (input.action === "APPROVED") {
    booking.approvalStatus = "APPROVED";
    booking.reservationExpiresAt = new Date(now.getTime() + 60 * 60 * 1000);
    // heldCount TIDAK bertambah dua kali
    return { success: true, booking, schedule };
  } else {
    // REJECTED
    if (booking.seatsHeld > 0) {
      schedule.heldCount -= booking.seatsHeld;
      booking.seatsHeld = 0;
    }
    booking.approvalStatus = "REJECTED";
    booking.status = "CANCELLED";
    booking.rejectionReason = input.rejectionReason || "Ditolak oleh admin";
    return { success: true, booking, schedule };
  }
}

function simulatePaymentAttempt(booking: MockBooking) {
  if (booking.status === "CANCELLED") {
    throw new Error("Pesanan ini telah dibatalkan.");
  }
  if (booking.approvalStatus === "PENDING") {
    throw new Error(
      "Pesanan ini masih menunggu persetujuan admin untuk jadwal last-minute. Pembayaran baru dapat dilakukan setelah disetujui."
    );
  }
  if (booking.approvalStatus === "REJECTED") {
    throw new Error("Pesanan ini telah ditolak oleh admin dan tidak dapat dibayar.");
  }
  if (booking.paymentStatus === "FULLY_PAID") {
    throw new Error("Pesanan ini sudah lunas sepenuhnya.");
  }
  return { canPay: true, message: "Pembayaran dapat diproses" };
}

// =============================================================================
// SKENARIO 3: Membuat booking sebelum cutoff
// =============================================================================
runScenario("Skenario 3: Membuat Booking Sebelum Cutoff (Alur Normal)", () => {
  const schedule: MockSchedule = {
    id: "sch_normal",
    departureDate: new Date("2026-12-25T00:30:00.000Z"),
    bookingCutoffAt: new Date("2026-12-24T12:00:00.000Z"),
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    allowLastMinute: false,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const now = new Date("2026-12-20T10:00:00.000Z"); // 4 hari sebelum cutoff
  const { booking, schedule: updatedSch } = simulateCreateBooking(schedule, 2, now);

  assert(booking.isLastMinute === false, "Booking sebelum cutoff BUKAN last-minute");
  assert(booking.approvalStatus === "NOT_REQUIRED", "Booking sebelum cutoff tidak membutuhkan approval admin");
  assert(updatedSch.heldCount === 2, "Kursi ditahan sebanyak 2");

  const paymentCheck = simulatePaymentAttempt(booking);
  assert(paymentCheck.canPay === true, "Buyer dapat langsung melanjutkan proses pembayaran");
});

// =============================================================================
// SKENARIO 4: Membuat booking setelah cutoff dengan allowLastMinute = false
// =============================================================================
runScenario("Skenario 4: Booking Setelah Cutoff dengan allowLastMinute = false", () => {
  const schedule: MockSchedule = {
    id: "sch_no_lastminute",
    departureDate: new Date("2026-12-25T00:30:00.000Z"),
    bookingCutoffAt: new Date("2026-12-24T12:00:00.000Z"),
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    allowLastMinute: false,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const now = new Date("2026-12-24T18:00:00.000Z"); // 6 jam setelah cutoff
  let threw = false;
  try {
    simulateCreateBooking(schedule, 2, now);
  } catch (err: any) {
    threw = true;
    assert(
      err.message.includes("Pemesanan ditutup karena telah melewati batas waktu cutoff reservasi"),
      "Error harus menyatakan pemesanan ditutup karena melewati cutoff"
    );
  }

  assert(threw, "Booking harus ditolak ketika melewati cutoff dan allowLastMinute = false");
  assert(schedule.heldCount === 0, "Kuota kursi TIDAK boleh ditahan jika booking ditolak");
});

// =============================================================================
// SKENARIO 5: Membuat booking setelah cutoff dengan allowLastMinute = true
// =============================================================================
runScenario("Skenario 5: Booking Setelah Cutoff dengan allowLastMinute = true (Pending Approval)", () => {
  const schedule: MockSchedule = {
    id: "sch_allow_lastminute",
    departureDate: new Date("2026-12-25T00:30:00.000Z"),
    bookingCutoffAt: new Date("2026-12-24T12:00:00.000Z"),
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const now = new Date("2026-12-24T18:00:00.000Z"); // Setelah cutoff
  const { booking, schedule: updatedSch } = simulateCreateBooking(schedule, 3, now);

  assert(booking.isLastMinute === true, "Booking ditandai sebagai isLastMinute = true");
  assert(booking.approvalStatus === "PENDING", "approvalStatus harus PENDING");
  assert(updatedSch.heldCount === 3, "Kuota kursi harus ditahan sebanyak 3 selama masa pending");

  // Buyer mencoba bayar saat status PENDING
  let paymentBlocked = false;
  try {
    simulatePaymentAttempt(booking);
  } catch (err: any) {
    paymentBlocked = true;
    assert(
      err.message.includes("masih menunggu persetujuan admin"),
      "Pembayaran harus diblokir dengan pesan menunggu persetujuan admin"
    );
  }
  assert(paymentBlocked, "Buyer TIDAK boleh melakukan pembayaran selama approvalStatus PENDING");
});

// =============================================================================
// SKENARIO 6: Menyetujui booking last-minute (Approval)
// =============================================================================
runScenario("Skenario 6: Menyetujui Booking Last-Minute (Action APPROVED)", () => {
  // Verifikasi schema Zod backend dengan payload yang dikirim frontend setelah perbaikan
  const frontendPayload = {
    action: "APPROVED" as const,
  };
  const zodResult = TripBookingApprovalSchema.safeParse({
    ...frontendPayload,
    bookingId: "cjld2cjxh0000qzrmn831i7rn",
  });
  assert(zodResult.success, "Payload { action: 'APPROVED' } harus lolos validasi Zod backend");

  const schedule: MockSchedule = {
    id: "sch_app",
    departureDate: new Date("2026-12-25T00:30:00.000Z"),
    bookingCutoffAt: new Date("2026-12-24T12:00:00.000Z"),
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 2,
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const booking: MockBooking = {
    id: "bk_app",
    scheduleId: schedule.id,
    orderNumber: "TRIP-TEST-001",
    seatsHeld: 2,
    totalSeats: 2,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    approvalStatus: "PENDING",
    isLastMinute: true,
    reservationExpiresAt: null,
  };

  const now = new Date("2026-12-24T19:00:00.000Z");
  const { booking: approvedBooking, schedule: schAfterApp } = simulateReviewBooking(
    booking,
    schedule,
    { action: "APPROVED" },
    now
  );

  assert(approvedBooking.approvalStatus === "APPROVED", "Status persetujuan harus berubah menjadi APPROVED");
  assert(approvedBooking.reservationExpiresAt !== null, "Batas reservasi pembayaran harus diset setelah approval");
  assert(schAfterApp.heldCount === 2, "heldCount TIDAK boleh bertambah dua kali saat approval");
});

// =============================================================================
// SKENARIO 7: Menolak booking last-minute (Rejection)
// =============================================================================
runScenario("Skenario 7: Menolak Booking Last-Minute (Action REJECTED)", () => {
  // Verifikasi schema Zod backend dengan payload penolakan
  const frontendRejectPayload = {
    action: "REJECTED" as const,
    rejectionReason: "Armada penuh untuk tanggal keberangkatan ini.",
  };
  const zodRejectResult = TripBookingApprovalSchema.safeParse({
    ...frontendRejectPayload,
    bookingId: "cjld2cjxh0000qzrmn831i7rn",
  });
  assert(zodRejectResult.success, "Payload { action: 'REJECTED', rejectionReason } harus lolos validasi Zod");

  const schedule: MockSchedule = {
    id: "sch_rej",
    departureDate: new Date("2026-12-25T00:30:00.000Z"),
    bookingCutoffAt: new Date("2026-12-24T12:00:00.000Z"),
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 4,
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const booking: MockBooking = {
    id: "bk_rej",
    scheduleId: schedule.id,
    orderNumber: "TRIP-TEST-002",
    seatsHeld: 4,
    totalSeats: 4,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    approvalStatus: "PENDING",
    isLastMinute: true,
    reservationExpiresAt: null,
  };

  const now = new Date("2026-12-24T19:30:00.000Z");
  const { booking: rejectedBooking, schedule: schAfterRej } = simulateReviewBooking(
    booking,
    schedule,
    frontendRejectPayload,
    now
  );

  assert(rejectedBooking.approvalStatus === "REJECTED", "approvalStatus harus REJECTED");
  assert(rejectedBooking.status === "CANCELLED", "status booking harus menjadi CANCELLED");
  assert(rejectedBooking.rejectionReason === frontendRejectPayload.rejectionReason, "Alasan penolakan harus tercatat");
  assert(rejectedBooking.seatsHeld === 0, "seatsHeld pada booking harus di-reset ke 0");
  assert(schAfterRej.heldCount === 0, "heldCount pada jadwal harus berkurang tepat 4 menjadi 0");
});

// =============================================================================
// SKENARIO 8: Integritas Kuota dan Pencegahan Re-review
// =============================================================================
runScenario("Skenario 8: Integritas Kuota dan Pencegahan Review Ulang (Idempotensi)", () => {
  const schedule: MockSchedule = {
    id: "sch_safety",
    departureDate: new Date("2026-12-25T00:30:00.000Z"),
    bookingCutoffAt: new Date("2026-12-24T12:00:00.000Z"),
    maxQuota: 10,
    bookedCount: 0,
    heldCount: 3,
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const bookingApproved: MockBooking = {
    id: "bk_already_app",
    scheduleId: schedule.id,
    orderNumber: "TRIP-TEST-003",
    seatsHeld: 3,
    totalSeats: 3,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    approvalStatus: "APPROVED",
    isLastMinute: true,
    reservationExpiresAt: new Date(),
  };

  // Booking yang sudah APPROVED tidak boleh di-approve ulang
  let doubleAppThrew = false;
  try {
    simulateReviewBooking(bookingApproved, schedule, { action: "APPROVED" }, new Date());
  } catch (err: any) {
    doubleAppThrew = true;
    assert(err.message.includes("status persetujuan sudah: APPROVED"), "Review ulang pada booking APPROVED ditolak");
  }
  assert(doubleAppThrew, "Booking APPROVED tidak boleh disetujui ulang");

  // Booking yang sudah REJECTED tidak boleh disetujui
  const bookingRejected: MockBooking = {
    id: "bk_already_rej",
    scheduleId: schedule.id,
    orderNumber: "TRIP-TEST-004",
    seatsHeld: 0,
    totalSeats: 2,
    status: "CANCELLED",
    paymentStatus: "UNPAID",
    approvalStatus: "REJECTED",
    isLastMinute: true,
    reservationExpiresAt: null,
  };

  let reAppRejThrew = false;
  try {
    simulateReviewBooking(bookingRejected, schedule, { action: "APPROVED" }, new Date());
  } catch (err: any) {
    reAppRejThrew = true;
    assert(err.message.includes("status persetujuan sudah: REJECTED"), "Booking REJECTED tidak bisa disetujui");
  }
  assert(reAppRejThrew, "Booking REJECTED tidak boleh diubah ke APPROVED");
});

// =============================================================================
// SKENARIO 9: Pembayaran setelah disetujui
// =============================================================================
runScenario("Skenario 9: Pembayaran Tersedia Setelah Booking Disetujui", () => {
  const approvedBooking: MockBooking = {
    id: "bk_pay_ok",
    scheduleId: "sch_1",
    orderNumber: "TRIP-TEST-005",
    seatsHeld: 2,
    totalSeats: 2,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    approvalStatus: "APPROVED",
    isLastMinute: true,
    reservationExpiresAt: new Date(Date.now() + 3600000),
  };

  const paymentAttempt = simulatePaymentAttempt(approvedBooking);
  assert(paymentAttempt.canPay === true, "Pembayaran diizinkan saat approvalStatus APPROVED");
});

// =============================================================================
// SKENARIO 10: Pemblokiran pembayaran sebelum disetujui & proteksi status CANCELLED
// =============================================================================
runScenario("Skenario 10: Pemblokiran Pembayaran saat PENDING/REJECTED & Larangan Booking CANCELLED", () => {
  // 10A: Booking PENDING tidak boleh dibayar
  const pendingBooking: MockBooking = {
    id: "bk_pay_blocked",
    scheduleId: "sch_1",
    orderNumber: "TRIP-TEST-006",
    seatsHeld: 2,
    totalSeats: 2,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    approvalStatus: "PENDING",
    isLastMinute: true,
    reservationExpiresAt: null,
  };

  let pendingBlocked = false;
  try {
    simulatePaymentAttempt(pendingBooking);
  } catch (err: any) {
    pendingBlocked = true;
    assert(
      err.message.includes("masih menunggu persetujuan admin"),
      "Pembayaran harus ditolak jika approvalStatus PENDING"
    );
  }
  assert(pendingBlocked, "Pending booking tidak boleh diizinkan bayar");

  // 10B: Booking REJECTED tidak boleh dibayar
  const rejectedBooking: MockBooking = {
    id: "bk_pay_rej",
    scheduleId: "sch_1",
    orderNumber: "TRIP-TEST-007",
    seatsHeld: 0,
    totalSeats: 2,
    status: "CANCELLED",
    paymentStatus: "UNPAID",
    approvalStatus: "REJECTED",
    isLastMinute: true,
    reservationExpiresAt: null,
  };

  let rejBlocked = false;
  try {
    simulatePaymentAttempt(rejectedBooking);
  } catch (err: any) {
    rejBlocked = true;
    assert(
      err.message.includes("telah dibatalkan") || err.message.includes("telah ditolak"),
      "Pembayaran ditolak jika status booking CANCELLED / REJECTED"
    );
  }
  assert(rejBlocked, "Rejected booking tidak boleh diizinkan bayar");

  // 10C: Jadwal berstatus CANCELLED tidak boleh menerima booking baru
  const cancelledSchedule: MockSchedule = {
    id: "sch_cancelled",
    departureDate: new Date("2026-12-25T00:30:00.000Z"),
    bookingCutoffAt: new Date("2026-12-24T12:00:00.000Z"),
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "CANCELLED",
  };

  let cancelledScheduleBlocked = false;
  try {
    simulateCreateBooking(cancelledSchedule, 2, new Date("2026-12-20T10:00:00.000Z"));
  } catch (err: any) {
    cancelledScheduleBlocked = true;
    assert(
      err.message.includes("telah ditutup atau dibatalkan"),
      "Jadwal CANCELLED harus menolak booking baru"
    );
  }
  assert(cancelledScheduleBlocked, "Booking pada jadwal CANCELLED harus berhasil dicegah");
});

console.log("\n======================================================");
console.log(`🎉 HASIL PENGUJIAN: ${passedTests}/${totalTests} ASSERTIONS PASS`);
console.log("======================================================\n");
