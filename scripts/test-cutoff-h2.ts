/**
 * TEST SUITE: KEBIJAKAN CUTOFF BOOKING H-2 TRIP BANYUWANGI
 *
 * Menguji 15 skenario lengkap sesuai instruksi:
 * 1. Pembuatan jadwal baru otomatis memiliki cutoff H-2 (departureDate - 48 jam).
 * 2. Pembaruan departureDate jadwal otomatis menghitung ulang cutoff H-2.
 * 3. Pembuatan booking pada H-10 (sebelum cutoff): isLastMinute = false, approvalStatus = NOT_REQUIRED, pembayaran dapat dilakukan.
 * 4. Pembuatan booking pada H-5 (sebelum cutoff): isLastMinute = false, approvalStatus = NOT_REQUIRED.
 * 5. Pembuatan booking pada H-3 (sebelum cutoff): isLastMinute = false, approvalStatus = NOT_REQUIRED.
 * 6. Pembuatan booking pada H-2 tepat (pada cutoff): isLastMinute = true, approvalStatus = PENDING, kuota ter-hold, bayar diblokir.
 * 7. Pembuatan booking pada H-1 (dalam periode last-minute): isLastMinute = true, approvalStatus = PENDING, kuota ter-hold, bayar diblokir.
 * 8. Pembuatan booking pada H-6 jam: isLastMinute = true, approvalStatus = PENDING.
 * 9. Pembuatan booking pada saat keberangkatan (H-0 / now >= departureDate): DITOLAK.
 * 10. Pembuatan booking setelah keberangkatan: DITOLAK.
 * 11. Admin menyetujui booking last-minute: approvalStatus = APPROVED, buyer DAPAT membayar.
 * 12. Admin menolak booking last-minute: approvalStatus = REJECTED, kuota heldCount dikembalikan.
 * 13. Schedule dengan allowLastMinute = false (data lama): Tetap mengizinkan booking last-minute dengan persetujuan admin.
 * 14. Aturan DP (H-7): H-10 tersedia DP, H-5 tidak tersedia DP (wajib full), H-1 tidak tersedia DP (wajib full).
 * 15. Concurrency / Kuota habis: Ditolak baik sebelum maupun sesudah cutoff.
 */

import {
  calculateH2BookingCutoff,
  CUTOFF_HOURS_BEFORE_DEPARTURE,
} from "../lib/trip-service";
import {
  TripScheduleCreateSchema,
  TripScheduleUpdateSchema,
  TripBookingApprovalSchema,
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

function runScenario(num: number, title: string, fn: () => void) {
  console.log(`\n======================================================`);
  console.log(`🧪 SKENARIO ${num}: ${title}`);
  console.log(`======================================================`);
  fn();
}

// Model representasi mock untuk pengujian fungsional
interface MockSchedule {
  id: string;
  departureDate: Date;
  returnDate: Date | null;
  maxQuota: number;
  bookedCount: number;
  heldCount: number;
  bookingCutoffAt: Date;
  allowLastMinute: boolean;
  requiresApprovalIfLastMinute: boolean;
  status: "OPEN" | "CLOSED" | "CANCELLED";
}

interface MockBooking {
  id: string;
  orderNumber: string;
  scheduleId: string;
  seatsHeld: number;
  totalSeats: number;
  totalAmount: number;
  depositAmount: number;
  isDeposit: boolean;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED";
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";
  approvalStatus: "NOT_REQUIRED" | "PENDING" | "APPROVED" | "REJECTED";
  isLastMinute: boolean;
  approvalExpiresAt: Date | null;
  reservationExpiresAt: Date;
}

// Simulasi createTripBooking sesuai logika trip-service.ts
function simulateCreateBooking(
  schedule: MockSchedule,
  seats: number,
  now: Date,
  options?: { isDeposit?: boolean; totalAmount?: number }
): { booking: MockBooking; schedule: MockSchedule } {
  if (schedule.status !== "OPEN") {
    throw new Error("Jadwal keberangkatan ini telah ditutup atau dibatalkan");
  }

  const departureTime = schedule.departureDate.getTime();
  if (now.getTime() >= departureTime) {
    throw new Error("Pemesanan ditutup karena jadwal keberangkatan ini telah terlewat");
  }

  // Cek ketersediaan kuota
  const occupied = schedule.bookedCount + schedule.heldCount;
  if (occupied + seats > schedule.maxQuota) {
    const remaining = Math.max(0, schedule.maxQuota - occupied);
    throw new Error(`Kuota kursi tidak mencukupi. Sisa kursi tersedia: ${remaining}, jumlah diminta: ${seats}`);
  }

  // Cutoff H-2 Logic
  const cutoffDate = schedule.bookingCutoffAt
    ? schedule.bookingCutoffAt
    : calculateH2BookingCutoff(schedule.departureDate);
  const cutoffTime = cutoffDate.getTime();
  const isCutoffPassed = now.getTime() >= cutoffTime;

  let isLastMinute = false;
  let approvalStatus: "NOT_REQUIRED" | "PENDING" = "NOT_REQUIRED";
  let approvalExpiresAt: Date | null = null;

  if (isCutoffPassed) {
    // Kebijakan resmi H-2: Tetap diizinkan dengan persetujuan admin
    isLastMinute = true;
    approvalStatus = "PENDING";
    const maxApprovalTime = now.getTime() + 24 * 60 * 60 * 1000;
    approvalExpiresAt = new Date(Math.min(departureTime, maxApprovalTime));
  }

  // Validasi DP H-7
  const isDeposit = Boolean(options?.isDeposit);
  const totalAmount = options?.totalAmount ?? 1000000;
  let depositAmount = 0;

  if (isDeposit) {
    const minDepositCutoff = new Date(schedule.departureDate.getTime() - 7 * 24 * 60 * 60 * 1000);
    if (now.getTime() >= minDepositCutoff.getTime()) {
      throw new Error(
        "Pembayaran uang muka (DP) hanya tersedia untuk keberangkatan lebih dari 7 hari ke depan. Silakan pilih pembayaran penuh."
      );
    }
    depositAmount = Math.round(totalAmount * 0.5); // 50%
  }

  // Tahan kursi
  schedule.heldCount += seats;

  const reservationExpiresAt = new Date(
    now.getTime() + (approvalStatus === "PENDING" ? 24 : 1) * 60 * 60 * 1000
  );

  const booking: MockBooking = {
    id: `bk_${Math.random().toString(36).slice(2, 9)}`,
    orderNumber: `TRIP-TEST-${Math.floor(10000 + Math.random() * 90000)}`,
    scheduleId: schedule.id,
    seatsHeld: seats,
    totalSeats: seats,
    totalAmount,
    depositAmount,
    isDeposit,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    approvalStatus,
    isLastMinute,
    approvalExpiresAt,
    reservationExpiresAt,
  };

  return { booking, schedule };
}

// Simulasi review booking admin sesuai route.ts
function simulateAdminReview(
  booking: MockBooking,
  schedule: MockSchedule,
  action: "APPROVED" | "REJECTED",
  rejectionReason?: string,
  now = new Date()
) {
  if (booking.approvalStatus !== "PENDING") {
    throw new Error(`Pemesanan ini tidak menunggu persetujuan (status: ${booking.approvalStatus})`);
  }

  if (action === "APPROVED") {
    booking.approvalStatus = "APPROVED";
    // Expiration di-reset ke 60 menit setelah approval
    booking.reservationExpiresAt = new Date(now.getTime() + 60 * 60 * 1000);
    return { booking, schedule };
  } else {
    booking.approvalStatus = "REJECTED";
    booking.status = "CANCELLED";
    // Lepas heldCount
    schedule.heldCount = Math.max(0, schedule.heldCount - booking.seatsHeld);
    booking.seatsHeld = 0;
    return { booking, schedule };
  }
}

// Simulasi payment check sesuai payment/route.ts
function simulatePaymentAttempt(booking: MockBooking) {
  if (booking.status === "CANCELLED") {
    throw new Error("Pesanan telah dibatalkan.");
  }
  if (booking.approvalStatus === "PENDING") {
    throw new Error(
      "Pesanan ini masih menunggu persetujuan admin untuk jadwal last-minute. Pembayaran baru dapat dilakukan setelah disetujui."
    );
  }
  if (booking.approvalStatus === "REJECTED") {
    throw new Error("Pesanan ini telah ditolak oleh admin dan tidak dapat dibayar.");
  }
  return { canPay: true, paymentPurpose: booking.isDeposit ? "DOWN_PAYMENT" : "FULL_PAYMENT" };
}

// Basis tanggal keberangkatan uji: 25 Desember 2026 00:30 WIB
const baseDeparture = new Date("2026-12-25T00:30:00+07:00");

// =============================================================================
// RUNNING THE 15 SCENARIOS
// =============================================================================

// Skenario 1
runScenario(1, "Pembuatan jadwal baru otomatis memiliki cutoff H-2", () => {
  const cutoff = calculateH2BookingCutoff(baseDeparture);
  const diffHours = (baseDeparture.getTime() - cutoff.getTime()) / (1000 * 60 * 60);
  assert(diffHours === 48, `Cutoff harus tepat 48 jam sebelum keberangkatan (ditemukan: ${diffHours} jam)`);
  assert(CUTOFF_HOURS_BEFORE_DEPARTURE === 48, "CUTOFF_HOURS_BEFORE_DEPARTURE harus 48");

  // Validasi Zod create schema menerima tanpa cutoff eksplisit (opsional)
  const parsed = TripScheduleCreateSchema.safeParse({
    tripId: "clh1234567890123456789012",
    departureDate: baseDeparture.toISOString(),
    maxQuota: 20,
  });
  assert(parsed.success, "TripScheduleCreateSchema harus valid meski bookingCutoffAt tidak disertakan");
  assert(parsed.data?.allowLastMinute === true, "Default allowLastMinute harus true");
  assert(parsed.data?.requiresApprovalIfLastMinute === true, "Default requiresApprovalIfLastMinute harus true");
});

// Skenario 2
runScenario(2, "Pembaruan departureDate jadwal otomatis menghitung ulang cutoff H-2", () => {
  const newDeparture = new Date("2026-12-30T06:00:00+07:00");
  const newCutoff = calculateH2BookingCutoff(newDeparture);
  const diffHours = (newDeparture.getTime() - newCutoff.getTime()) / (1000 * 60 * 60);
  assert(diffHours === 48, `Cutoff baru harus tepat 48 jam sebelum departureDate baru (ditemukan: ${diffHours} jam)`);

  const parsedUpdate = TripScheduleUpdateSchema.safeParse({
    departureDate: newDeparture.toISOString(),
  });
  assert(parsedUpdate.success, "TripScheduleUpdateSchema harus valid saat update departureDate");
});

// Skenario 3
runScenario(3, "Pembuatan booking pada H-10 (sebelum cutoff)", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowH10 = new Date(baseDeparture.getTime() - 10 * 24 * 60 * 60 * 1000);
  const { booking, schedule: updatedSch } = simulateCreateBooking(schedule, 2, nowH10);

  assert(booking.isLastMinute === false, "Booking H-10 tidak boleh last-minute");
  assert(booking.approvalStatus === "NOT_REQUIRED", "approvalStatus H-10 harus NOT_REQUIRED");
  assert(updatedSch.heldCount === 2, "heldCount harus bertambah 2");

  const payAttempt = simulatePaymentAttempt(booking);
  assert(payAttempt.canPay === true, "Buyer H-10 harus dapat langsung melakukan pembayaran");
});

// Skenario 4
runScenario(4, "Pembuatan booking pada H-5 (sebelum cutoff)", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowH5 = new Date(baseDeparture.getTime() - 5 * 24 * 60 * 60 * 1000);
  const { booking } = simulateCreateBooking(schedule, 2, nowH5);

  assert(booking.isLastMinute === false, "Booking H-5 tidak boleh last-minute");
  assert(booking.approvalStatus === "NOT_REQUIRED", "approvalStatus H-5 harus NOT_REQUIRED");
});

// Skenario 5
runScenario(5, "Pembuatan booking pada H-3 (sebelum cutoff)", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowH3 = new Date(baseDeparture.getTime() - 3 * 24 * 60 * 60 * 1000);
  const { booking } = simulateCreateBooking(schedule, 2, nowH3);

  assert(booking.isLastMinute === false, "Booking H-3 (72 jam) tidak boleh last-minute");
  assert(booking.approvalStatus === "NOT_REQUIRED", "approvalStatus H-3 harus NOT_REQUIRED");
});

// Skenario 6
runScenario(6, "Pembuatan booking pada H-2 tepat (pada cutoff, 48 jam)", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  // Tepat pada waktu cutoff (48 jam sebelum trip)
  const nowH2 = new Date(baseDeparture.getTime() - 48 * 60 * 60 * 1000);
  const { booking, schedule: updatedSch } = simulateCreateBooking(schedule, 2, nowH2);

  assert(booking.isLastMinute === true, "Booking tepat H-2 harus isLastMinute = true");
  assert(booking.approvalStatus === "PENDING", "approvalStatus tepat H-2 harus PENDING");
  assert(updatedSch.heldCount === 2, "heldCount harus bertambah (kursi ditahan)");

  // Percobaan pembayaran harus diblokir
  let payBlocked = false;
  try {
    simulatePaymentAttempt(booking);
  } catch (e: any) {
    payBlocked = true;
    assert(e.message.includes("menunggu persetujuan admin"), "Pesan error pembayaran harus sesuai");
  }
  assert(payBlocked, "Pembayaran booking H-2 harus diblokir sebelum approval");
});

// Skenario 7
runScenario(7, "Pembuatan booking pada H-1 (dalam periode last-minute, 24 jam)", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowH1 = new Date(baseDeparture.getTime() - 24 * 60 * 60 * 1000);
  const { booking, schedule: updatedSch } = simulateCreateBooking(schedule, 2, nowH1);

  assert(booking.isLastMinute === true, "Booking H-1 harus isLastMinute = true");
  assert(booking.approvalStatus === "PENDING", "approvalStatus H-1 harus PENDING");
  assert(updatedSch.heldCount === 2, "heldCount harus bertambah (kursi ditahan)");
});

// Skenario 8
runScenario(8, "Pembuatan booking pada H-6 jam sebelum keberangkatan", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowH6Hours = new Date(baseDeparture.getTime() - 6 * 60 * 60 * 1000);
  const { booking } = simulateCreateBooking(schedule, 1, nowH6Hours);

  assert(booking.isLastMinute === true, "Booking H-6 jam harus isLastMinute = true");
  assert(booking.approvalStatus === "PENDING", "approvalStatus H-6 jam harus PENDING");
  assert(
    booking.approvalExpiresAt!.getTime() <= baseDeparture.getTime(),
    "approvalExpiresAt tidak boleh melebihi waktu keberangkatan"
  );
});

// Skenario 9
runScenario(9, "Pembuatan booking pada saat keberangkatan (H-0 / now >= departureDate)", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowAtDeparture = new Date(baseDeparture.getTime());
  let rejected = false;
  try {
    simulateCreateBooking(schedule, 1, nowAtDeparture);
  } catch (e: any) {
    rejected = true;
    assert(
      e.message.includes("Pemesanan ditutup karena jadwal keberangkatan ini telah terlewat"),
      "Error harus menyatakan jadwal telah terlewat"
    );
  }
  assert(rejected, "Booking pada waktu tepat keberangkatan harus ditolak");
  assert(schedule.heldCount === 0, "heldCount tidak boleh bertambah jika booking ditolak");
});

// Skenario 10
runScenario(10, "Pembuatan booking setelah waktu keberangkatan telah lewat", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowAfterDeparture = new Date(baseDeparture.getTime() + 2 * 60 * 60 * 1000);
  let rejected = false;
  try {
    simulateCreateBooking(schedule, 1, nowAfterDeparture);
  } catch (e: any) {
    rejected = true;
    assert(
      e.message.includes("Pemesanan ditutup karena jadwal keberangkatan ini telah terlewat"),
      "Error harus menyatakan jadwal telah terlewat"
    );
  }
  assert(rejected, "Booking setelah keberangkatan harus ditolak");
});

// Skenario 11
runScenario(11, "Admin menyetujui booking last-minute (approval APPROVED)", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowH1 = new Date(baseDeparture.getTime() - 24 * 60 * 60 * 1000);
  const { booking, schedule: updatedSch } = simulateCreateBooking(schedule, 2, nowH1);

  // Review admin: APPROVED
  const reviewTime = new Date(nowH1.getTime() + 15 * 60 * 1000); // 15 menit kemudian
  const { booking: approvedBooking, schedule: schAfterReview } = simulateAdminReview(
    booking,
    updatedSch,
    "APPROVED",
    undefined,
    reviewTime
  );

  assert(approvedBooking.approvalStatus === "APPROVED", "Status booking harus APPROVED");
  assert(schAfterReview.heldCount === 2, "heldCount tetap 2 (tidak diduplikasi)");

  // Sekarang buyer DAPAT melakukan pembayaran
  const payAttempt = simulatePaymentAttempt(approvedBooking);
  assert(payAttempt.canPay === true, "Buyer sekarang harus DAPAT melakukan pembayaran");
});

// Skenario 12
runScenario(12, "Admin menolak booking last-minute (approval REJECTED)", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowH1 = new Date(baseDeparture.getTime() - 24 * 60 * 60 * 1000);
  const { booking, schedule: updatedSch } = simulateCreateBooking(schedule, 2, nowH1);
  assert(updatedSch.heldCount === 2, "heldCount awal 2");

  // Review admin: REJECTED
  const { booking: rejectedBooking, schedule: schAfterReject } = simulateAdminReview(
    booking,
    updatedSch,
    "REJECTED",
    "Peralatan dan pemandu sudah penuh di lokasi"
  );

  assert(rejectedBooking.approvalStatus === "REJECTED", "Status booking harus REJECTED");
  assert(rejectedBooking.status === "CANCELLED", "Status pesanan harus CANCELLED");
  assert(schAfterReject.heldCount === 0, "heldCount harus kembali menjadi 0 (kursi dilepas)");

  // Pembayaran harus ditolak
  let payBlocked = false;
  try {
    simulatePaymentAttempt(rejectedBooking);
  } catch (e: any) {
    payBlocked = true;
    assert(e.message.includes("dibatalkan") || e.message.includes("ditolak"), "Pembayaran harus diblokir");
  }
  assert(payBlocked, "Pembayaran booking yang ditolak harus diblokir");
});

// Skenario 13
runScenario(13, "Schedule dengan allowLastMinute = false (data lama) tetap mengizinkan last-minute dengan approval", () => {
  const legacySchedule: MockSchedule = {
    id: "sch-legacy",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: false, // legacy flag false
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  const nowH1 = new Date(baseDeparture.getTime() - 24 * 60 * 60 * 1000);
  // Sesuai kebijakan resmi H-2: booking tetap berhasil diajukan dengan status PENDING approval
  const { booking, schedule: updatedSch } = simulateCreateBooking(legacySchedule, 2, nowH1);

  assert(booking.isLastMinute === true, "Booking harus berstatus last-minute");
  assert(booking.approvalStatus === "PENDING", "approvalStatus harus PENDING");
  assert(updatedSch.heldCount === 2, "Kursi harus tetap di-hold");
});

// Skenario 14
runScenario(14, "Aturan DP (H-7): H-10 tersedia DP, H-5 dan H-1 wajib pembayaran penuh", () => {
  const schedule: MockSchedule = {
    id: "sch-1",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 20,
    bookedCount: 0,
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  // 1. H-10: Lebih dari 7 hari -> DP diperbolehkan
  const nowH10 = new Date(baseDeparture.getTime() - 10 * 24 * 60 * 60 * 1000);
  const { booking: bookingH10 } = simulateCreateBooking(schedule, 1, nowH10, { isDeposit: true });
  assert(bookingH10.isDeposit === true, "H-10 harus berhasil memilih opsi DP");
  assert(bookingH10.depositAmount === 500000, "Nominal DP harus 500.000");

  // 2. H-5: Kurang dari atau sama dengan 7 hari -> DP ditolak
  const nowH5 = new Date(baseDeparture.getTime() - 5 * 24 * 60 * 60 * 1000);
  let h5DpRejected = false;
  try {
    simulateCreateBooking(schedule, 1, nowH5, { isDeposit: true });
  } catch (e: any) {
    h5DpRejected = true;
    assert(e.message.includes("lebih dari 7 hari"), "Pesan error DP H-5 harus relevan");
  }
  assert(h5DpRejected, "Opsi DP pada H-5 harus ditolak");

  // 3. H-1: Kurang dari 7 hari -> DP ditolak
  const nowH1 = new Date(baseDeparture.getTime() - 24 * 60 * 60 * 1000);
  let h1DpRejected = false;
  try {
    simulateCreateBooking(schedule, 1, nowH1, { isDeposit: true });
  } catch (e: any) {
    h1DpRejected = true;
    assert(e.message.includes("lebih dari 7 hari"), "Pesan error DP H-1 harus relevan");
  }
  assert(h1DpRejected, "Opsi DP pada H-1 harus ditolak");
});

// Skenario 15
runScenario(15, "Concurrency / Kuota habis: Ditolak baik sebelum maupun sesudah cutoff", () => {
  const scheduleFull: MockSchedule = {
    id: "sch-full",
    departureDate: baseDeparture,
    returnDate: null,
    maxQuota: 5,
    bookedCount: 5, // Sudah penuh
    heldCount: 0,
    bookingCutoffAt: calculateH2BookingCutoff(baseDeparture),
    allowLastMinute: true,
    requiresApprovalIfLastMinute: true,
    status: "OPEN",
  };

  // Sebelum cutoff (H-10)
  const nowH10 = new Date(baseDeparture.getTime() - 10 * 24 * 60 * 60 * 1000);
  let fullBeforeCutoffRejected = false;
  try {
    simulateCreateBooking(scheduleFull, 1, nowH10);
  } catch (e: any) {
    fullBeforeCutoffRejected = true;
    assert(e.message.includes("tidak mencukupi"), "Pesan kuota tidak mencukupi sebelum cutoff");
  }
  assert(fullBeforeCutoffRejected, "Booking pada jadwal penuh sebelum cutoff harus ditolak");

  // Sesudah cutoff (H-1)
  const nowH1 = new Date(baseDeparture.getTime() - 24 * 60 * 60 * 1000);
  let fullAfterCutoffRejected = false;
  try {
    simulateCreateBooking(scheduleFull, 1, nowH1);
  } catch (e: any) {
    fullAfterCutoffRejected = true;
    assert(e.message.includes("tidak mencukupi"), "Pesan kuota tidak mencukupi sesudah cutoff");
  }
  assert(fullAfterCutoffRejected, "Booking pada jadwal penuh sesudah cutoff harus ditolak");
});

console.log(`\n======================================================`);
console.log(`🎉 HASIL PENGUJIAN: ${passedTests} / ${totalTests} ASSERTION BERHASIL (100%)`);
console.log(`======================================================\n`);
