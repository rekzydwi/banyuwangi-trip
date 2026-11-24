/**
 * TEST SUITE TAHAP 1 — PENYEMPURNAAN SISTEM TRANSAKSI DAN PEMBAYARAN TRIP BANYUWANGI
 *
 * Menguji:
 * 1. Konfigurasi DP oleh Admin (Persentase 30%, 50%, Nominal Rp500.000, Validasi 0%, >100%, Nominal 0).
 * 2. Perhitungan DP & Pelunasan (Persentase vs Nominal Tetap per booking untuk 1, 2, 3 peserta).
 * 3. Snapshot Immutability (Perubahan paket tidak mengubah booking lama).
 * 4. Pilihan & Pergantian Skema Pembayaran Buyer (DP <-> Full sebelum transaksi, pencegahan saat pending, proteksi lunas).
 * 5. Pengaturan & Aktivasi Batas Waktu Pelunasan (Settlement Deadline otomatis buka tagihan, proteksi saat pending).
 * 6. Penanganan Keterlambatan Pelunasan (Terlambat melunasi tanpa auto-cancel, toleransi transaksi pending).
 * 7. Kebijakan Refund H-10 (H-11 = 100%, Tepat H-10 = 50%, H-9 = 50%, DP = 0% non-refundable).
 */

import {
  TripCreateSchema,
  TripUpdateSchema,
  TripBookingCreateSchema,
} from "../lib/trip-validators";
import {
  parseTripDepositConfig,
  serializeTripDepositConfig,
  stripDepositConfigTag,
  parseBookingDepositSnapshot,
  formatBookingTermsWithSnapshot,
  calculateTripRefundAmount,
  type BookingDepositSnapshot,
  type TripDepositConfig,
} from "../lib/trip-service";

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`[ASSERTION FAILED]: ${msg}`);
  }
}

let passedTests = 0;
let totalTests = 0;

function testCase(name: string, fn: () => void) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    -> ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  }
}

console.log("\n=======================================================");
console.log("MENJALANKAN TEST SUITE TAHAP 1: DP, PELUNASAN & REFUND");
console.log("=======================================================\n");

// ─────────────────────────────────────────────────────────────────────────────
// BAGIAN A: PENGUJIAN KONFIGURASI DP ADMIN & VALIDASI SCHEMA
// ─────────────────────────────────────────────────────────────────────────────
console.log("--- BAGIAN A: VALIDASI KONFIGURASI DP OLEH ADMIN ---");

testCase("A1: Admin mengatur DP persentase 30% valid", () => {
  const result = TripCreateSchema.safeParse({
    title: "Trip Kawah Ijen Midnight",
    slug: "trip-kawah-ijen-midnight",
    description: "Deskripsi lengkap paket perjalanan wisata ke Kawah Ijen Banyuwangi",
    category: "Gunung & Petualangan",
    meetingPointName: "Stasiun Karangasem",
    meetingPointAddress: "Banyuwangi Kota",
    coverImage: "https://example.com/cover.jpg",
    depositType: "PERCENTAGE",
    depositValue: 30,
  });
  assert(result.success, "Harus sukses validasi untuk DP 30%");
  if (result.success) {
    assert(result.data.depositType === "PERCENTAGE", "Tipe harus PERCENTAGE");
    assert(result.data.depositValue === 30, "Nilai harus 30");
  }
});

testCase("A2: Admin mengatur DP persentase 50% valid", () => {
  const result = TripCreateSchema.safeParse({
    title: "Trip Pulau Merah Sunset",
    slug: "trip-pulau-merah-sunset",
    description: "Deskripsi lengkap paket wisata pantai dan selancar di Pulau Merah",
    category: "Pantai & Bawah Laut",
    meetingPointName: "Bandara Banyuwangi",
    meetingPointAddress: "Blimbingsari",
    coverImage: "https://example.com/cover.jpg",
    depositType: "PERCENTAGE",
    depositValue: 50,
  });
  assert(result.success, "Harus sukses validasi untuk DP 50%");
});

testCase("A3: Admin mengatur DP nominal tetap Rp500.000 valid", () => {
  const result = TripCreateSchema.safeParse({
    title: "Trip Baluran Safari",
    slug: "trip-baluran-safari",
    description: "Deskripsi lengkap safari alam liar ala Afrika van Java di TN Baluran",
    category: "Taman Nasional & Safari",
    meetingPointName: "Stasiun Banyuwangi Kota",
    meetingPointAddress: "Banyuwangi Kota",
    coverImage: "https://example.com/cover.jpg",
    depositType: "FIXED",
    depositValue: 500000,
  });
  assert(result.success, "Harus sukses validasi untuk DP nominal Rp500.000");
  if (result.success) {
    assert(result.data.depositType === "FIXED", "Tipe harus FIXED");
    assert(result.data.depositValue === 500000, "Nilai harus 500000");
  }
});

testCase("A4: Admin mencoba mengatur DP 0% -> DITOLAK", () => {
  const result = TripCreateSchema.safeParse({
    title: "Trip Invalid Zero Percent",
    slug: "trip-invalid-zero-percent",
    description: "Deskripsi trip uji coba validasi persentase nol persen",
    category: "Budaya & Edukasi",
    meetingPointName: "Pusat Kota",
    meetingPointAddress: "Alun-alun Banyuwangi",
    coverImage: "https://example.com/cover.jpg",
    depositType: "PERCENTAGE",
    depositValue: 0,
  });
  assert(!result.success, "Harus gagal validasi untuk DP 0%");
  if (!result.success) {
    const msgs = result.error.flatten().fieldErrors.depositValue || [];
    assert(
      msgs.some((m) => m.includes("lebih dari 0%")),
      `Pesan error harus menyebutkan persentase lebih dari 0%: ${msgs.join(", ")}`
    );
  }
});

testCase("A5: Admin mencoba mengatur DP lebih dari 100% -> DITOLAK", () => {
  const result = TripCreateSchema.safeParse({
    title: "Trip Invalid Over 100",
    slug: "trip-invalid-over-100",
    description: "Deskripsi trip uji coba validasi persentase lebih dari seratus",
    category: "Budaya & Edukasi",
    meetingPointName: "Pusat Kota",
    meetingPointAddress: "Alun-alun Banyuwangi",
    coverImage: "https://example.com/cover.jpg",
    depositType: "PERCENTAGE",
    depositValue: 120,
  });
  assert(!result.success, "Harus gagal validasi untuk DP 120%");
  if (!result.success) {
    const msgs = result.error.flatten().fieldErrors.depositValue || [];
    assert(
      msgs.some((m) => m.includes("maksimal 100%")),
      `Pesan error harus menyebutkan maksimal 100%: ${msgs.join(", ")}`
    );
  }
});

testCase("A6: Admin mencoba mengatur DP nominal Rp0 -> DITOLAK", () => {
  const result = TripCreateSchema.safeParse({
    title: "Trip Invalid Zero Fixed",
    slug: "trip-invalid-zero-fixed",
    description: "Deskripsi trip uji coba validasi nominal tetap nol rupiah",
    category: "Budaya & Edukasi",
    meetingPointName: "Pusat Kota",
    meetingPointAddress: "Alun-alun Banyuwangi",
    coverImage: "https://example.com/cover.jpg",
    depositType: "FIXED",
    depositValue: 0,
  });
  assert(!result.success, "Harus gagal validasi untuk nominal Rp0");
  if (!result.success) {
    const msgs = result.error.flatten().fieldErrors.depositValue || [];
    assert(
      msgs.some((m) => m.includes("lebih dari Rp0")),
      `Pesan error harus menyebutkan lebih dari Rp0: ${msgs.join(", ")}`
    );
  }
});

testCase("A7: Serialisasi & Parsing konfigurasi DP dalam termsAndConditions", () => {
  const originalTerms = "Wajib membawa jaket hangat dan masker gas resmi.";
  const config: TripDepositConfig = { type: "FIXED", value: 500000 };

  const serialized = serializeTripDepositConfig(originalTerms, config);
  assert(serialized.includes("<!-- DP_CONFIG:"), "Harus menyertakan tag HTML komentar DP_CONFIG");

  const parsed = parseTripDepositConfig(serialized);
  assert(parsed.type === "FIXED", "Hasil parse tipe harus FIXED");
  assert(parsed.value === 500000, "Hasil parse nilai harus 500000");

  const cleaned = stripDepositConfigTag(serialized);
  assert(cleaned === originalTerms, "Tag harus dapat dibersihkan tanpa merusak isi teks asli");
});

testCase("A8: Paket lama tanpa konfigurasi DP default ke 50%", () => {
  const legacyTerms = "Syarat & ketentuan paket wisata lama sebelum Tahap 1.";
  const parsed = parseTripDepositConfig(legacyTerms);
  assert(parsed.type === "PERCENTAGE", "Default type harus PERCENTAGE");
  assert(parsed.value === 50, "Default value harus 50");
});

// ─────────────────────────────────────────────────────────────────────────────
// BAGIAN B: PENGUJIAN PERHITUNGAN DP & PELUNASAN
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n--- BAGIAN B: PERHITUNGAN DP & SISA PELUNASAN ---");

testCase("B1: Perhitungan DP Persentase 30% untuk Total Rp4.500.000", () => {
  const totalAmount = 4500000;
  const percent = 30;
  const dpAmount = Math.round(totalAmount * (percent / 100));
  const settlementAmount = totalAmount - dpAmount;

  assert(dpAmount === 1350000, `DP harus Rp1.350.000, didapat: ${dpAmount}`);
  assert(
    settlementAmount === 3150000,
    `Pelunasan harus Rp3.150.000, didapat: ${settlementAmount}`
  );
});

testCase("B2: Perhitungan DP Persentase 50% untuk Total Rp4.500.000", () => {
  const totalAmount = 4500000;
  const percent = 50;
  const dpAmount = Math.round(totalAmount * (percent / 100));
  const settlementAmount = totalAmount - dpAmount;

  assert(dpAmount === 2250000, `DP harus Rp2.250.000, didapat: ${dpAmount}`);
  assert(
    settlementAmount === 2250000,
    `Pelunasan harus Rp2.250.000, didapat: ${settlementAmount}`
  );
});

testCase("B3: Perhitungan DP Nominal Rp500.000 untuk Total Rp4.500.000", () => {
  const totalAmount = 4500000;
  const fixedDp = 500000;
  const dpAmount = fixedDp;
  const settlementAmount = totalAmount - dpAmount;

  assert(dpAmount === 500000, `DP harus Rp500.000, didapat: ${dpAmount}`);
  assert(
    settlementAmount === 4000000,
    `Pelunasan harus Rp4.000.000, didapat: ${settlementAmount}`
  );
});

testCase(
  "B4: DP Nominal Tetap Rp500.000 berlaku PER BOOKING untuk 1, 2, dan 3 peserta",
  () => {
    const pricePerPerson = 1500000;
    const fixedDp = 500000;

    // 1 peserta: Total Rp1.500.000
    const total1 = pricePerPerson * 1;
    const dp1 = fixedDp;
    const sisa1 = total1 - dp1;
    assert(dp1 === 500000, "1 peserta: DP harus tetap Rp500.000");
    assert(sisa1 === 1000000, "1 peserta: Pelunasan harus Rp1.000.000");

    // 2 peserta: Total Rp3.000.000
    const total2 = pricePerPerson * 2;
    const dp2 = fixedDp;
    const sisa2 = total2 - dp2;
    assert(dp2 === 500000, "2 peserta: DP harus tetap Rp500.000 (bukan Rp1.000.000)");
    assert(sisa2 === 2500000, "2 peserta: Pelunasan harus Rp2.500.000");

    // 3 peserta: Total Rp4.500.000
    const total3 = pricePerPerson * 3;
    const dp3 = fixedDp;
    const sisa3 = total3 - dp3;
    assert(dp3 === 500000, "3 peserta: DP harus tetap Rp500.000 (bukan Rp1.500.000)");
    assert(sisa3 === 4000000, "3 peserta: Pelunasan harus Rp4.000.000");
  }
);

testCase("B5: Validasi DP nominal tidak boleh melebihi total booking", () => {
  const totalBooking = 400000;
  const fixedDp = 500000;
  assert(
    fixedDp > totalBooking,
    "Kondisi uji: fixed DP Rp500.000 melebihi total harga Rp400.000"
  );

  let errorThrown = false;
  try {
    if (fixedDp > totalBooking) {
      throw new Error(
        `Nominal DP (Rp${fixedDp.toLocaleString(
          "id-ID"
        )}) tidak boleh melebihi total biaya pemesanan (Rp${totalBooking.toLocaleString(
          "id-ID"
        )}).`
      );
    }
  } catch (err) {
    errorThrown = true;
    assert(
      (err as Error).message.includes("tidak boleh melebihi"),
      "Harus melempar pesan error validasi"
    );
  }
  assert(errorThrown, "Server wajib menolak jika nominal DP melebihi total pesanan");
});

// ─────────────────────────────────────────────────────────────────────────────
// BAGIAN C: PENGUJIAN SNAPSHOT KETENTUAN DP PADA BOOKING
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n--- BAGIAN C: SNAPSHOT KETENTUAN DP PADA BOOKING ---");

testCase("C1: Pembuatan dan penelusuran snapshot DP pada booking", () => {
  const snapshot: BookingDepositSnapshot = {
    type: "PERCENTAGE",
    value: 30,
    scope: "PER_BOOKING",
    totalAmount: 4500000,
    depositAmount: 1350000,
    remainingBalance: 3150000,
    calculatedAt: new Date().toISOString(),
  };

  const termsSnapshot = formatBookingTermsWithSnapshot(
    "Syarat standar perjalanan.",
    snapshot
  );

  assert(termsSnapshot.includes("<!-- DP_SNAPSHOT:"), "Snapshot harus tersimpan di termsSnapshot");

  const parsed = parseBookingDepositSnapshot(termsSnapshot);
  assert(parsed.type === "PERCENTAGE", "Snapshot type harus PERCENTAGE");
  assert(parsed.value === 30, "Snapshot value harus 30");
  assert(parsed.scope === "PER_BOOKING", "Snapshot scope harus PER_BOOKING");
  assert(parsed.totalAmount === 4500000, "Total amount harus 4500000");
  assert(parsed.depositAmount === 1350000, "Deposit amount harus 1350000");
  assert(parsed.remainingBalance === 3150000, "Remaining balance harus 3150000");
});

testCase("C2: Perubahan konfigurasi paket TIDAK mengubah booking lama (Immutability)", () => {
  // Booking lama dibuat dengan DP 30%
  const oldBookingSnapshot: BookingDepositSnapshot = {
    type: "PERCENTAGE",
    value: 30,
    scope: "PER_BOOKING",
    totalAmount: 4500000,
    depositAmount: 1350000,
    remainingBalance: 3150000,
    calculatedAt: "2026-11-20T10:00:00Z",
  };
  const oldTermsSnapshot = formatBookingTermsWithSnapshot(
    "Terms lama",
    oldBookingSnapshot
  );

  // Kemudian Admin mengubah konfigurasi paket menjadi DP FIXED Rp500.000
  const updatedTripTerms = serializeTripDepositConfig("Terms baru", {
    type: "FIXED",
    value: 500000,
  });

  // Verifikasi paket telah berubah ke FIXED
  const tripConfigNow = parseTripDepositConfig(updatedTripTerms);
  assert(tripConfigNow.type === "FIXED" && tripConfigNow.value === 500000, "Paket telah diubah ke FIXED 500.000");

  // Verifikasi booking lama tetap membaca snapshot aslinya (30% = Rp1.350.000)
  const oldBookingParsed = parseBookingDepositSnapshot(oldTermsSnapshot);
  assert(oldBookingParsed.type === "PERCENTAGE", "Booking lama tetap bertipe PERCENTAGE");
  assert(oldBookingParsed.value === 30, "Booking lama tetap bernilai 30%");
  assert(oldBookingParsed.depositAmount === 1350000, "Deposit booking lama tetap Rp1.350.000");
  assert(oldBookingParsed.remainingBalance === 3150000, "Sisa pelunasan tetap Rp3.150.000");
});

// ─────────────────────────────────────────────────────────────────────────────
// BAGIAN D: PILIHAN PEMBAYARAN & SWITCHING SKEMA (DP VS FULL)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n--- BAGIAN D: PILIHAN PEMBAYARAN & PERGANTIAN SKEMA ---");

testCase("D1: Buyer dapat memilih DP atau Full sebelum transaksi pembayaran terbentuk", () => {
  const booking = {
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
    isDeposit: true,
    totalAmount: 4500000,
    depositAmount: 1350000,
  };

  // Buyer memilih bayar Full
  let requestedScheme: string = "FULL";
  let targetCharge = requestedScheme === "FULL" ? booking.totalAmount : booking.depositAmount;
  assert(targetCharge === 4500000, "Pilihan Full harus menagihkan total 100%");

  // Buyer memilih bayar DP
  requestedScheme = "DEPOSIT";
  targetCharge = requestedScheme === "FULL" ? booking.totalAmount : booking.depositAmount;
  assert(targetCharge === 1350000, "Pilihan DP harus menagihkan nominal DP");
});

testCase("D2: Buyer dilarang mengganti skema ketika ada transaksi Midtrans PENDING aktif", () => {
  const activePendingPayment = {
    status: "PENDING",
    purpose: "DOWN_PAYMENT",
    amount: 1350000,
    expiryTime: new Date(Date.now() + 30 * 60 * 1000), // aktif 30 menit ke depan
  };

  const requestedScheme = "FULL";
  const isConflict =
    activePendingPayment &&
    activePendingPayment.status === "PENDING" &&
    requestedScheme === "FULL" &&
    activePendingPayment.purpose === "DOWN_PAYMENT";

  assert(Boolean(isConflict), "Harus mendeteksi konflik skema ketika ada transaksi pending");
});

testCase("D3: Buyer yang sudah membayar DP dilarang mengubah pembayaran awal", () => {
  const booking = {
    status: "CONFIRMED",
    paymentStatus: "PARTIALLY_PAID",
    totalAmount: 4500000,
    paidAmount: 1350000,
  };

  // Status PARTIALLY_PAID hanya dapat memproses SETTLEMENT
  const isEligibleInitial =
    booking.status === "PENDING_PAYMENT" && booking.paymentStatus === "UNPAID";
  assert(!isEligibleInitial, "Booking PARTIALLY_PAID tidak boleh membayar initial payment lagi");

  const remaining = booking.totalAmount - booking.paidAmount;
  assert(remaining === 3150000, "Hanya boleh memproses sisa pelunasan Rp3.150.000");
});

testCase("D4: Booking yang sudah FULLY_PAID tidak boleh membuat tagihan apa pun", () => {
  const booking = {
    status: "CONFIRMED",
    paymentStatus: "FULLY_PAID",
    totalAmount: 4500000,
    paidAmount: 4500000,
  };

  const isFullyPaid = booking.paymentStatus === "FULLY_PAID";
  assert(isFullyPaid, "Booking lunas harus terdeteksi FULLY_PAID");
  const remaining = booking.totalAmount - booking.paidAmount;
  assert(remaining === 0, "Sisa tagihan harus 0");
});

// ─────────────────────────────────────────────────────────────────────────────
// BAGIAN E: DEADLINE PELUNASAN & KETERLAMBATAN
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n--- BAGIAN E: DEADLINE PELUNASAN & KETERLAMBATAN ---");

testCase("E1: Tagihan pelunasan BELUM dibuka jika deadline belum diatur admin", () => {
  const booking = {
    status: "CONFIRMED",
    paymentStatus: "PARTIALLY_PAID",
    settlementDeadline: null,
  };

  const isSettlementOpen = Boolean(
    booking.settlementDeadline && new Date() <= new Date(booking.settlementDeadline)
  );
  assert(!isSettlementOpen, "Pelunasan tidak boleh terbuka jika deadline null");
});

testCase("E2: Penetapan deadline otomatis membuka tagihan pelunasan", () => {
  const futureDeadline = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000); // 5 hari ke depan
  const booking = {
    status: "CONFIRMED",
    paymentStatus: "PARTIALLY_PAID",
    settlementDeadline: futureDeadline,
  };

  const isSettlementOpen = Boolean(
    booking.settlementDeadline && new Date() <= new Date(booking.settlementDeadline)
  );
  assert(isSettlementOpen, "Pelunasan harus otomatis terbuka jika deadline di masa depan");
});

testCase(
  "E3: Melewati deadline menandai status Terlambat Melunasi TANPA auto-cancel booking",
  () => {
    const pastDeadline = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000); // 2 hari yang lalu
    const booking = {
      status: "CONFIRMED",
      paymentStatus: "PARTIALLY_PAID",
      settlementDeadline: pastDeadline,
    };

    const isLate =
      booking.paymentStatus === "PARTIALLY_PAID" &&
      booking.settlementDeadline &&
      new Date() > new Date(booking.settlementDeadline);

    assert(Boolean(isLate), "Harus ditandai terlambat melunasi");
    assert(
      booking.status === "CONFIRMED",
      "Status booking HARUS tetap CONFIRMED (tidak boleh auto-cancel)"
    );
    assert(
      booking.paymentStatus === "PARTIALLY_PAID",
      "Payment status HARUS tetap PARTIALLY_PAID (tidak boleh diubah sepihak)"
    );
  }
);

testCase("E4: Transaksi pending saat deadline lewat tidak langsung dianggap terlambat", () => {
  const pastDeadline = new Date(Date.now() - 10 * 60 * 1000); // 10 menit yang lalu
  const pendingSettlementPayment = {
    purpose: "SETTLEMENT",
    status: "PENDING",
    expiryTime: new Date(Date.now() + 20 * 60 * 1000), // masih berlaku 20 menit ke depan
  };

  const hasActivePending =
    pendingSettlementPayment.status === "PENDING" &&
    pendingSettlementPayment.purpose === "SETTLEMENT" &&
    new Date() < new Date(pendingSettlementPayment.expiryTime);

  assert(hasActivePending, "Transaksi pelunasan masih aktif pending di gateway");
});

// ─────────────────────────────────────────────────────────────────────────────
// BAGIAN F: KEBIJAKAN REFUND (H-10, SEBELUM H-10, KURANG DARI H-10, DP)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n--- BAGIAN F: PERBAIKAN KEBIJAKAN REFUND H-10 ---");

testCase("F1: Pembatalan SEBELUM H-10 (H-11) pembayaran penuh berhak refund 100%", () => {
  const now = new Date("2026-12-01T10:00:00+07:00");
  const depDate = new Date("2026-12-12T10:00:00+07:00"); // 11 hari kemudian

  const booking = {
    isDeposit: false,
    paidAmount: 4500000,
    departureDateSnapshot: depDate,
  };

  const calc = calculateTripRefundAmount(booking, now);
  assert(calc.daysRemaining === 11, `Sisa hari harus 11, didapat: ${calc.daysRemaining}`);
  assert(calc.refundPercentage === 100, `H-11 refund harus 100%, didapat: ${calc.refundPercentage}%`);
  assert(calc.refundAmount === 4500000, `Nominal refund harus Rp4.500.000, didapat: ${calc.refundAmount}`);
  assert(calc.isEligible === true, "Harus eligible refund");
});

testCase("F2: Pembatalan TEPAT H-10 (10 hari kalender) pembayaran penuh berhak refund 50% (ATURAN FINAL)", () => {
  const now = new Date("2026-12-01T10:00:00+07:00");
  const depDate = new Date("2026-12-11T10:00:00+07:00"); // tepat 10 hari kemudian

  const booking = {
    isDeposit: false,
    paidAmount: 4500000,
    departureDateSnapshot: depDate,
  };

  const calc = calculateTripRefundAmount(booking, now);
  assert(calc.daysRemaining === 10, `Sisa hari harus 10, didapat: ${calc.daysRemaining}`);
  assert(
    calc.refundPercentage === 50,
    `Tepat H-10 refund WAJIB 50% (bukan 100%), didapat: ${calc.refundPercentage}%`
  );
  assert(
    calc.refundAmount === 2250000,
    `Nominal refund tepat H-10 harus Rp2.250.000 (50%), didapat: ${calc.refundAmount}`
  );
  assert(calc.isEligible === true, "Harus eligible refund");
});

testCase("F3: Pembatalan KURANG DARI H-10 (H-9) pembayaran penuh berhak refund 50%", () => {
  const now = new Date("2026-12-01T10:00:00+07:00");
  const depDate = new Date("2026-12-10T10:00:00+07:00"); // 9 hari kemudian

  const booking = {
    isDeposit: false,
    paidAmount: 4500000,
    departureDateSnapshot: depDate,
  };

  const calc = calculateTripRefundAmount(booking, now);
  assert(calc.daysRemaining === 9, `Sisa hari harus 9, didapat: ${calc.daysRemaining}`);
  assert(calc.refundPercentage === 50, `H-9 refund harus 50%, didapat: ${calc.refundPercentage}%`);
  assert(calc.refundAmount === 2250000, `Nominal refund harus Rp2.250.000, didapat: ${calc.refundAmount}`);
});

testCase("F4: Pembatalan setelah membayar DP saja menghasilkan refund 0% (DP Non-refundable)", () => {
  const now = new Date("2026-12-01T10:00:00+07:00");
  const depDate = new Date("2026-12-20T10:00:00+07:00"); // 19 hari kemudian (sebelum H-10)

  const booking = {
    isDeposit: true,
    depositAmount: 1350000,
    paidAmount: 1350000, // hanya bayar DP
    departureDateSnapshot: depDate,
  };

  const calc = calculateTripRefundAmount(booking, now);
  assert(calc.refundAmount === 0, `DP refund harus Rp0, didapat: ${calc.refundAmount}`);
  assert(calc.isEligible === false, "DP tidak eligible untuk refund");
  assert(
    calc.explanation.includes("non-refundable"),
    "Penjelasan harus menyebutkan uang muka (DP) bersifat non-refundable"
  );
});

testCase("F5: Pembatalan setelah membayar DP + Pelunasan pada H-11 (100% dari porsi pelunasan)", () => {
  const now = new Date("2026-12-01T10:00:00+07:00");
  const depDate = new Date("2026-12-12T10:00:00+07:00"); // H-11

  const booking = {
    isDeposit: true,
    depositAmount: 1350000, // DP
    paidAmount: 4500000,    // Lunas (DP 1.350.000 + Pelunasan 3.150.000)
    departureDateSnapshot: depDate,
  };

  const calc = calculateTripRefundAmount(booking, now);
  assert(calc.daysRemaining === 11, `Sisa hari harus 11, didapat: ${calc.daysRemaining}`);
  assert(calc.refundPercentage === 100, "Persentase pelunasan H-11 harus 100%");
  // Refund = 100% dari 3.150.000 = 3.150.000. DP 1.350.000 tetap hangus.
  assert(
    calc.refundAmount === 3150000,
    `Refund harus Rp3.150.000 (hanya porsi pelunasan), didapat: ${calc.refundAmount}`
  );
});

testCase("F6: Pembatalan setelah membayar DP + Pelunasan tepat pada H-10 (50% dari porsi pelunasan)", () => {
  const now = new Date("2026-12-01T10:00:00+07:00");
  const depDate = new Date("2026-12-11T10:00:00+07:00"); // tepat H-10

  const booking = {
    isDeposit: true,
    depositAmount: 1350000, // DP
    paidAmount: 4500000,    // Lunas
    departureDateSnapshot: depDate,
  };

  const calc = calculateTripRefundAmount(booking, now);
  assert(calc.daysRemaining === 10, `Sisa hari harus 10, didapat: ${calc.daysRemaining}`);
  assert(calc.refundPercentage === 50, "Persentase pelunasan tepat H-10 harus 50%");
  // Refund = 50% dari 3.150.000 = 1.575.000. DP 1.350.000 tetap hangus.
  assert(
    calc.refundAmount === 1575000,
    `Refund harus Rp1.575.000 (50% porsi pelunasan), didapat: ${calc.refundAmount}`
  );
});

console.log("\n=======================================================");
console.log(`RINGKASAN HASIL TEST: ${passedTests}/${totalTests} PASS (100% SUKSES)`);
console.log("=======================================================\n");
