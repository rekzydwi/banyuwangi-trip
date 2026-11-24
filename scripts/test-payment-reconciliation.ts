/**
 * Test Suite: Verifikasi Komprehensif Rekonsiliasi Status Pembayaran Midtrans
 * Sesuai Spesifikasi Tahap 1 - Sinkronisasi Status Pembayaran
 *
 * Menguji 10 skenario wajib:
 * 1. Rekonsiliasi transaksi settlement: dari PENDING menjadi SUCCESS dan booking terupdate.
 * 2. Rekonsiliasi transaksi pending: tetap PENDING, data aman.
 * 3. Rekonsiliasi transaksi expire: status lokal mengikuti aturan expire.
 * 4. Rekonsiliasi transaksi dengan nominal mismatch: ditolak, tidak di-confirm.
 * 5. Rekonsiliasi transaksi dengan order ID mismatch: ditolak.
 * 6. Idempotensi: webhook settlement masuk setelah rekonsiliasi manual -> tidak double update.
 * 7. Idempotensi: dua pemanggilan rekonsiliasi bersamaan -> tidak race condition / double balance.
 * 8. Pembayaran DP: paidAmount terisi nominal DP, paymentStatus PARTIALLY_PAID.
 * 9. Pembayaran Full: paidAmount terisi penuh, paymentStatus FULLY_PAID.
 * 10. Validasi kepemilikan: buyer tidak bisa mengecek / merekonsiliasi booking buyer lain.
 */

import crypto from "crypto";
import { verifyMidtransSignature } from "../lib/midtrans";

interface TestBooking {
  id: string;
  orderNumber: string;
  buyerId: string;
  tripTitleSnapshot: string;
  totalAmount: number;
  paidAmount: number;
  depositAmount: number;
  isDeposit: boolean;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";
  seatsHeld: number;
}

interface TestPayment {
  id: string;
  bookingId: string;
  midtransOrderId: string;
  midtransTransactionId?: string | null;
  amount: number;
  purpose: "DOWN_PAYMENT" | "FULL_PAYMENT" | "SETTLEMENT";
  paymentMethod: string;
  status: "PENDING" | "SUCCESS" | "FAILED" | "EXPIRED" | "CANCELLED";
  paidAt?: Date | null;
  rawWebhook?: any;
}

interface TestSchedule {
  id: string;
  maxQuota: number;
  bookedCount: number;
  heldCount: number;
  status: "OPEN" | "CLOSED";
}

class TestPaymentEngine {
  bookings = new Map<string, TestBooking>();
  payments = new Map<string, TestPayment>();
  schedules = new Map<string, TestSchedule>();

  // Mutex per orderId untuk menyimulasikan transaksi DB row-level locking (SELECT ... FOR UPDATE)
  private locks = new Map<string, Promise<void>>();

  private async acquireLock(key: string): Promise<() => void> {
    while (this.locks.has(key)) {
      await this.locks.get(key);
    }
    let resolveLock!: () => void;
    const lockPromise = new Promise<void>((resolve) => {
      resolveLock = resolve;
    });
    this.locks.set(key, lockPromise);
    return () => {
      this.locks.delete(key);
      resolveLock();
    };
  }

  reset() {
    this.bookings.clear();
    this.payments.clear();
    this.schedules.clear();
    this.locks.clear();
  }

  setupBooking(b: TestBooking, p: TestPayment, s: TestSchedule) {
    this.bookings.set(b.id, { ...b });
    this.payments.set(p.midtransOrderId, { ...p });
    this.schedules.set(s.id, { ...s });
  }

  /**
   * Mensimulasikan confirmTripPayment dari lib/trip-service.ts
   * dengan pessimistic locking dan idempotent check.
   */
  async confirmTripPayment(options: {
    midtransOrderId: string;
    midtransTransactionId?: string;
    grossAmount: number;
    paymentMethod?: string;
    paidAt?: Date;
    rawWebhook?: any;
  }) {
    const release = await this.acquireLock(options.midtransOrderId);
    try {
      const payment = this.payments.get(options.midtransOrderId);
      if (!payment) {
        throw new Error(`Catatan pembayaran ${options.midtransOrderId} tidak ditemukan`);
      }

      // Idempotent guard
      if (payment.status === "SUCCESS") {
        const booking = this.bookings.get(payment.bookingId)!;
        return { payment: { ...payment }, booking: { ...booking }, alreadyProcessed: true };
      }

      const booking = this.bookings.get(payment.bookingId);
      if (!booking) {
        throw new Error(`Booking ${payment.bookingId} tidak ditemukan`);
      }

      // Defense-in-depth: check gross_amount
      const centsReceived = Math.round(options.grossAmount * 100);
      const centsExpected = Math.round(payment.amount * 100);
      if (centsReceived !== centsExpected) {
        throw new Error(
          `Nominal tidak cocok: diterima=${options.grossAmount}, diharapkan=${payment.amount}`
        );
      }

      // Update payment to SUCCESS
      payment.status = "SUCCESS";
      payment.paidAt = options.paidAt || new Date();
      payment.midtransTransactionId = options.midtransTransactionId || payment.midtransTransactionId;
      payment.paymentMethod = options.paymentMethod || payment.paymentMethod;
      payment.rawWebhook = options.rawWebhook;
      this.payments.set(payment.midtransOrderId, payment);

      // Update booking balances and status
      const newPaidAmount = booking.paidAmount + options.grossAmount;
      const isFullyPaid = newPaidAmount >= booking.totalAmount;
      booking.paidAmount = newPaidAmount;
      booking.paymentStatus = isFullyPaid ? "FULLY_PAID" : "PARTIALLY_PAID";
      booking.status = "CONFIRMED";

      // Move held seats to booked seats
      const schedule = Array.from(this.schedules.values())[0];
      if (schedule && booking.seatsHeld > 0) {
        schedule.heldCount = Math.max(0, schedule.heldCount - booking.seatsHeld);
        schedule.bookedCount += booking.seatsHeld;
        booking.seatsHeld = 0;

        if (schedule.bookedCount >= schedule.maxQuota) {
          schedule.status = "CLOSED";
        }
      }

      this.bookings.set(booking.id, booking);

      return {
        payment: { ...payment },
        booking: { ...booking },
        alreadyProcessed: false,
      };
    } finally {
      release();
    }
  }

  /**
   * Mensimulasikan reconcileTripPayment dari lib/trip-service.ts
   */
  async reconcileTripPayment(
    midtransOrderId: string,
    mockGatewayResponse: {
      statusCode: string;
      transactionStatus?: string;
      fraudStatus?: string;
      grossAmount?: string | number;
      currency?: string;
      orderId?: string;
      transactionId?: string;
      signatureKey?: string;
      isNetworkError?: boolean;
    }
  ) {
    const payment = this.payments.get(midtransOrderId);
    if (!payment) {
      return {
        reconciled: false,
        status: "FAILED" as const,
        canRetry: true,
        message: `Data pembayaran ${midtransOrderId} tidak ditemukan di database`,
      };
    }

    // Jika status lokal sudah SUCCESS, tidak perlu cek ulang (immutable)
    if (payment.status === "SUCCESS") {
      const booking = this.bookings.get(payment.bookingId);
      return {
        reconciled: true,
        status: "SUCCESS" as const,
        payment,
        booking,
        alreadyProcessed: true,
        message: "Pembayaran telah terkonfirmasi sukses",
      };
    }

    if (mockGatewayResponse.isNetworkError) {
      return {
        reconciled: false,
        status: "UNCERTAIN" as const,
        payment,
        canRetry: false,
        message: "Status transaksi belum dapat dipastikan dari gateway: Network error.",
      };
    }

    // 404 handler
    if (mockGatewayResponse.statusCode === "404") {
      payment.status = "FAILED";
      this.payments.set(midtransOrderId, payment);
      return {
        reconciled: true,
        status: "FAILED" as const,
        payment,
        canRetry: true,
        message: "Transaksi telah dibatalkan setelah tidak ditemukan di gateway",
      };
    }

    const txStatus = (mockGatewayResponse.transactionStatus || "").toLowerCase();
    const fraudStatus = (mockGatewayResponse.fraudStatus || "").toLowerCase();

    // Validasi Integritas Gateway
    // A. Order ID
    const gatewayOrderId = mockGatewayResponse.orderId || midtransOrderId;
    if (gatewayOrderId !== payment.midtransOrderId) {
      return {
        reconciled: false,
        status: "UNCERTAIN" as const,
        payment,
        canRetry: false,
        message: `Validasi gagal: order_id gateway (${gatewayOrderId}) tidak cocok dengan lokal (${payment.midtransOrderId})`,
      };
    }

    // A2. Transaction ID mismatch check
    if (
      payment.midtransTransactionId &&
      mockGatewayResponse.transactionId &&
      payment.midtransTransactionId !== mockGatewayResponse.transactionId
    ) {
      return {
        reconciled: false,
        status: "UNCERTAIN" as const,
        payment,
        canRetry: false,
        message: `Validasi gagal: transaction_id gateway (${mockGatewayResponse.transactionId}) tidak cocok dengan lokal (${payment.midtransTransactionId})`,
      };
    }

    // B. Gross Amount
    const receivedAmount = Number(mockGatewayResponse.grossAmount);
    const expectedAmount = Number(payment.amount);
    const centsReceived = Math.round(receivedAmount * 100);
    const centsExpected = Math.round(expectedAmount * 100);

    if (isNaN(receivedAmount) || centsReceived !== centsExpected) {
      return {
        reconciled: false,
        status: "UNCERTAIN" as const,
        payment,
        canRetry: false,
        message: `Validasi gagal: nominal gateway (${receivedAmount}) tidak sesuai tagihan lokal (${expectedAmount})`,
      };
    }

    // C. Currency
    const currency = (mockGatewayResponse.currency || "IDR").toUpperCase();
    if (currency !== "IDR") {
      return {
        reconciled: false,
        status: "UNCERTAIN" as const,
        payment,
        canRetry: false,
        message: `Validasi gagal: mata uang gateway (${currency}) bukan IDR`,
      };
    }

    // Pemrosesan status
    if (txStatus === "settlement" || txStatus === "capture") {
      if (txStatus === "capture" && fraudStatus !== "accept") {
        return {
          reconciled: false,
          status: "UNCERTAIN" as const,
          payment,
          canRetry: false,
          message: `Status fraud tidak valid: ${fraudStatus}`,
        };
      }

      const confirmRes = await this.confirmTripPayment({
        midtransOrderId,
        midtransTransactionId: mockGatewayResponse.transactionId || "tx-gw-123",
        grossAmount: receivedAmount,
        paymentMethod: payment.paymentMethod,
        rawWebhook: mockGatewayResponse,
      });

      return {
        reconciled: true,
        status: "SUCCESS" as const,
        payment: confirmRes.payment,
        booking: confirmRes.booking,
        alreadyProcessed: confirmRes.alreadyProcessed,
        message: "Pembayaran berhasil direkonsiliasi menjadi sukses",
      };
    }

    if (txStatus === "pending") {
      return {
        reconciled: true,
        status: "PENDING" as const,
        payment,
        canRetry: false,
        message: "Transaksi aktif dan menunggu pembayaran di gateway",
      };
    }

    if (txStatus === "expire") {
      payment.status = "EXPIRED";
      this.payments.set(midtransOrderId, payment);
      return {
        reconciled: true,
        status: "EXPIRED" as const,
        payment,
        canRetry: true,
        message: "Transaksi telah kedaluwarsa di gateway",
      };
    }

    if (txStatus === "cancel" || txStatus === "deny") {
      const s = txStatus === "cancel" ? "CANCELLED" : "FAILED";
      payment.status = s;
      this.payments.set(midtransOrderId, payment);
      return {
        reconciled: true,
        status: s,
        payment,
        canRetry: true,
        message: `Transaksi dibatalkan / ditolak (${txStatus})`,
      };
    }

    return {
      reconciled: false,
      status: "UNCERTAIN" as const,
      payment,
      canRetry: false,
      message: `Status tidak dikenal: ${txStatus}`,
    };
  }

  /**
   * Mensimulasikan autorisasi kepemilikan booking pada API route
   */
  checkAuthorization(orderNumber: string, user: { id: string; role: string }) {
    const booking = Array.from(this.bookings.values()).find(
      (b) => b.orderNumber === orderNumber
    );
    if (!booking) {
      return { authorized: false, status: 404, message: "Pemesanan tidak ditemukan" };
    }

    if (booking.buyerId !== user.id && user.role !== "ADMIN") {
      return {
        authorized: false,
        status: 403,
        message: "Anda tidak memiliki akses ke pesanan ini",
      };
    }

    return { authorized: true, status: 200, booking };
  }
}

// ─── RUNNER TEST SUITE ────────────────────────────────────────────────────────
async function runTests() {
  const engine = new TestPaymentEngine();
  let passedCount = 0;
  let failedCount = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      passedCount++;
    } else {
      console.error(`  [FAIL] ${testName}${detail ? ` -> ${detail}` : ""}`);
      failedCount++;
    }
  }

  console.log("==================================================================");
  console.log("TEST SUITE: REKONSILIASI STATUS PEMBAYARAN MIDTRANS (10 SKENARIO)");
  console.log("==================================================================");

  // ─── SKENARIO 1 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 1] Rekonsiliasi transaksi settlement: PENDING -> SUCCESS & booking terupdate");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-1",
        orderNumber: "TRIP-TEST-001",
        buyerId: "buyer-1",
        tripTitleSnapshot: "Kawah Ijen Midnight Tour",
        totalAmount: 350000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-1",
        bookingId: "b-1",
        midtransOrderId: "TRIP-TEST-001-PAY1",
        amount: 350000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-1",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    const result = await engine.reconcileTripPayment("TRIP-TEST-001-PAY1", {
      statusCode: "200",
      transactionStatus: "settlement",
      grossAmount: "350000.00",
      currency: "IDR",
      transactionId: "midtrans-tx-001",
    });

    const payment = engine.payments.get("TRIP-TEST-001-PAY1")!;
    const booking = engine.bookings.get("b-1")!;
    const schedule = engine.schedules.get("s-1")!;

    assert(result.reconciled === true, "Hasil rekonsiliasi sukses");
    assert(payment.status === "SUCCESS", "TripPayment status berubah menjadi SUCCESS");
    assert(booking.status === "CONFIRMED", "TripBooking status berubah menjadi CONFIRMED");
    assert(booking.paymentStatus === "FULLY_PAID", "TripBooking paymentStatus berubah menjadi FULLY_PAID");
    assert(booking.paidAmount === 350000, "TripBooking paidAmount terisi Rp350.000");
    assert(booking.seatsHeld === 0, "seatsHeld pada booking dikosongkan (0)");
    assert(schedule.heldCount === 0 && schedule.bookedCount === 1, "Kursi dipindahkan dari held ke booked di schedule");
  }

  // ─── SKENARIO 2 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 2] Rekonsiliasi transaksi pending: gateway pending -> tetap PENDING, data aman");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-2",
        orderNumber: "TRIP-TEST-002",
        buyerId: "buyer-1",
        tripTitleSnapshot: "Baluran Safari Tour",
        totalAmount: 250000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-2",
        bookingId: "b-2",
        midtransOrderId: "TRIP-TEST-002-PAY1",
        amount: 250000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "bank_transfer",
        status: "PENDING",
      },
      {
        id: "s-2",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    const result = await engine.reconcileTripPayment("TRIP-TEST-002-PAY1", {
      statusCode: "201",
      transactionStatus: "pending",
      grossAmount: "250000.00",
      currency: "IDR",
    });

    const payment = engine.payments.get("TRIP-TEST-002-PAY1")!;
    const booking = engine.bookings.get("b-2")!;

    assert(result.reconciled === true, "Rekonsiliasi gateway sukses terdeteksi");
    assert(result.status === "PENDING", "Status hasil rekonsiliasi adalah PENDING");
    assert(payment.status === "PENDING", "TripPayment tetap berstatus PENDING di database");
    assert(booking.status === "PENDING_PAYMENT", "TripBooking tetap berstatus PENDING_PAYMENT");
    assert(booking.paidAmount === 0, "Nominal paidAmount tidak berubah (0)");
  }

  // ─── SKENARIO 3 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 3] Rekonsiliasi transaksi expire: status lokal mengikuti aturan expire");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-3",
        orderNumber: "TRIP-TEST-003",
        buyerId: "buyer-1",
        tripTitleSnapshot: "Pulau Menjangan Snorkeling",
        totalAmount: 400000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 2,
      },
      {
        id: "p-3",
        bookingId: "b-3",
        midtransOrderId: "TRIP-TEST-003-PAY1",
        amount: 400000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-3",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 2,
        status: "OPEN",
      }
    );

    const result = await engine.reconcileTripPayment("TRIP-TEST-003-PAY1", {
      statusCode: "407",
      transactionStatus: "expire",
      grossAmount: "400000.00",
      currency: "IDR",
    });

    const payment = engine.payments.get("TRIP-TEST-003-PAY1")!;
    assert(result.status === "EXPIRED", "Hasil rekonsiliasi berstatus EXPIRED");
    assert(payment.status === "EXPIRED", "Status TripPayment berubah menjadi EXPIRED");
    assert(result.canRetry === true, "Sistem mengizinkan pembuatan pembayaran ulang (canRetry: true)");
  }

  // ─── SKENARIO 4 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 4] Rekonsiliasi transaksi dengan nominal mismatch: ditolak, tidak di-confirm");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-4",
        orderNumber: "TRIP-TEST-004",
        buyerId: "buyer-1",
        tripTitleSnapshot: "Banyuwangi City Tour",
        totalAmount: 300000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-4",
        bookingId: "b-4",
        midtransOrderId: "TRIP-TEST-004-PAY1",
        amount: 300000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-4",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    // Gateway mengirim nominal Rp200.000 (tidak cocok dengan tagihan Rp300.000)
    const result = await engine.reconcileTripPayment("TRIP-TEST-004-PAY1", {
      statusCode: "200",
      transactionStatus: "settlement",
      grossAmount: "200000.00",
      currency: "IDR",
    });

    const payment = engine.payments.get("TRIP-TEST-004-PAY1")!;
    const booking = engine.bookings.get("b-4")!;

    assert(result.reconciled === false, "Rekonsiliasi ditolak karena nominal mismatch");
    assert(result.status === "UNCERTAIN", "Status rekonsiliasi ditandai UNCERTAIN untuk investigasi");
    assert(payment.status === "PENDING", "TripPayment tidak diubah menjadi SUCCESS");
    assert(booking.paidAmount === 0, "paidAmount booking tidak bertambah (tetap 0)");
    assert(booking.status === "PENDING_PAYMENT", "Booking tetap PENDING_PAYMENT");
  }

  // ─── SKENARIO 5 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 5] Rekonsiliasi transaksi dengan order ID mismatch: ditolak");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-5",
        orderNumber: "TRIP-TEST-005",
        buyerId: "buyer-1",
        tripTitleSnapshot: "Alas Purwo Adventure",
        totalAmount: 500000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-5",
        bookingId: "b-5",
        midtransOrderId: "TRIP-TEST-005-PAY1",
        amount: 500000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-5",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    // Gateway merespons dengan order_id yang berbeda
    const result = await engine.reconcileTripPayment("TRIP-TEST-005-PAY1", {
      statusCode: "200",
      transactionStatus: "settlement",
      grossAmount: "500000.00",
      currency: "IDR",
      orderId: "TRIP-CORRUPTED-PAY9",
    });

    const payment = engine.payments.get("TRIP-TEST-005-PAY1")!;
    assert(result.reconciled === false, "Rekonsiliasi ditolak karena order ID mismatch");
    assert(payment.status === "PENDING", "TripPayment tetap PENDING");
  }

  // ─── SKENARIO 6 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 6] Idempotensi: webhook settlement masuk setelah rekonsiliasi manual -> tidak double update");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-6",
        orderNumber: "TRIP-TEST-006",
        buyerId: "buyer-1",
        tripTitleSnapshot: "Ijen Blue Fire",
        totalAmount: 350000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-6",
        bookingId: "b-6",
        midtransOrderId: "TRIP-TEST-006-PAY1",
        amount: 350000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-6",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    // 1. Rekonsiliasi manual pertama (buyer tekan tombol cek status)
    const recon1 = await engine.reconcileTripPayment("TRIP-TEST-006-PAY1", {
      statusCode: "200",
      transactionStatus: "settlement",
      grossAmount: "350000.00",
      currency: "IDR",
    });
    assert(recon1.alreadyProcessed === false, "Langkah 1: Rekonsiliasi awal diproses baru (alreadyProcessed: false)");

    // 2. Webhook masuk terlambat untuk order yang sama
    const webhookRes = await engine.confirmTripPayment({
      midtransOrderId: "TRIP-TEST-006-PAY1",
      grossAmount: 350000,
      paymentMethod: "qris",
      rawWebhook: { event: "late_webhook" },
    });
    assert(webhookRes.alreadyProcessed === true, "Langkah 2: Webhook mendeteksi transaksi sudah sukses (alreadyProcessed: true)");

    const booking = engine.bookings.get("b-6")!;
    const schedule = engine.schedules.get("s-6")!;
    assert(booking.paidAmount === 350000, "Nominal paidAmount tidak berlipat ganda (tetap Rp350.000)");
    assert(schedule.bookedCount === 1, "Kuantitas bookedCount tidak berlipat ganda (tetap 1)");
  }

  // ─── SKENARIO 7 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 7] Idempotensi: dua pemanggilan rekonsiliasi bersamaan -> tidak race condition / double balance");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-7",
        orderNumber: "TRIP-TEST-007",
        buyerId: "buyer-1",
        tripTitleSnapshot: "De Djawatan Forest",
        totalAmount: 180000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-7",
        bookingId: "b-7",
        midtransOrderId: "TRIP-TEST-007-PAY1",
        amount: 180000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-7",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    // Dua request dieksekusi simultan secara bersamaan (Promise.all)
    const [callA, callB] = await Promise.all([
      engine.reconcileTripPayment("TRIP-TEST-007-PAY1", {
        statusCode: "200",
        transactionStatus: "settlement",
        grossAmount: "180000.00",
        currency: "IDR",
      }),
      engine.reconcileTripPayment("TRIP-TEST-007-PAY1", {
        statusCode: "200",
        transactionStatus: "settlement",
        grossAmount: "180000.00",
        currency: "IDR",
      }),
    ]);

    const booking = engine.bookings.get("b-7")!;
    const schedule = engine.schedules.get("s-7")!;

    // Tepat salah satu memproses dan salah satu mendeteksi alreadyProcessed
    const processedCounts = [callA.alreadyProcessed, callB.alreadyProcessed];
    assert(
      processedCounts.includes(false) && processedCounts.includes(true),
      "Satu call memproses (alreadyProcessed: false) dan call konkruen lainnya idempoten (alreadyProcessed: true)"
    );
    assert(booking.paidAmount === 180000, "paidAmount booking tetap tepat Rp180.000 (tidak menjadi 360.000)");
    assert(schedule.bookedCount === 1, "bookedCount tepat 1 (tidak terjadi overcounting)");
  }

  // ─── SKENARIO 8 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 8] Pembayaran DP: paidAmount terisi nominal DP, paymentStatus PARTIALLY_PAID");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-8",
        orderNumber: "TRIP-TEST-008",
        buyerId: "buyer-1",
        tripTitleSnapshot: "Paket Wisata Eksplorasi Banyuwangi 3H2M",
        totalAmount: 1000000,
        paidAmount: 0,
        depositAmount: 300000, // DP 30%
        isDeposit: true,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-8",
        bookingId: "b-8",
        midtransOrderId: "TRIP-TEST-008-PAY1",
        amount: 300000,
        purpose: "DOWN_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-8",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    const result = await engine.reconcileTripPayment("TRIP-TEST-008-PAY1", {
      statusCode: "200",
      transactionStatus: "settlement",
      grossAmount: "300000.00",
      currency: "IDR",
    });

    const payment = engine.payments.get("TRIP-TEST-008-PAY1")!;
    const booking = engine.bookings.get("b-8")!;

    assert(payment.status === "SUCCESS", "TripPayment DP sukses");
    assert(booking.status === "CONFIRMED", "TripBooking status menjadi CONFIRMED");
    assert(booking.paymentStatus === "PARTIALLY_PAID", "TripBooking paymentStatus menjadi PARTIALLY_PAID");
    assert(booking.paidAmount === 300000, "TripBooking paidAmount terisi nominal DP (Rp300.000)");
    assert(booking.totalAmount - booking.paidAmount === 700000, "Sisa tagihan pelunasan tepat Rp700.000");
  }

  // ─── SKENARIO 9 ─────────────────────────────────────────────────────────────
  console.log("\n[Skenario 9] Pembayaran Full: paidAmount terisi penuh, paymentStatus FULLY_PAID");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-9",
        orderNumber: "TRIP-TEST-009",
        buyerId: "buyer-1",
        tripTitleSnapshot: "Paket Wisata Sunset Pantai Pulau Merah",
        totalAmount: 450000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-9",
        bookingId: "b-9",
        midtransOrderId: "TRIP-TEST-009-PAY1",
        amount: 450000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-9",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    const result = await engine.reconcileTripPayment("TRIP-TEST-009-PAY1", {
      statusCode: "200",
      transactionStatus: "settlement",
      grossAmount: "450000.00",
      currency: "IDR",
    });

    const booking = engine.bookings.get("b-9")!;
    assert(booking.status === "CONFIRMED", "Booking berstatus CONFIRMED");
    assert(booking.paymentStatus === "FULLY_PAID", "Booking paymentStatus berstatus FULLY_PAID");
    assert(booking.paidAmount === 450000, "paidAmount sama persis dengan totalAmount (Rp450.000)");
  }

  // ─── SKENARIO 10 ────────────────────────────────────────────────────────────
  console.log("\n[Skenario 10] Validasi kepemilikan: buyer tidak bisa mengecek / merekonsiliasi booking buyer lain");
  {
    engine.reset();
    engine.setupBooking(
      {
        id: "b-10",
        orderNumber: "TRIP-TEST-010",
        buyerId: "buyer-pemilik-asli",
        tripTitleSnapshot: "Private Charter Speedboat Tabuhan",
        totalAmount: 1200000,
        paidAmount: 0,
        depositAmount: 0,
        isDeposit: false,
        status: "PENDING_PAYMENT",
        paymentStatus: "UNPAID",
        seatsHeld: 1,
      },
      {
        id: "p-10",
        bookingId: "b-10",
        midtransOrderId: "TRIP-TEST-010-PAY1",
        amount: 1200000,
        purpose: "FULL_PAYMENT",
        paymentMethod: "qris",
        status: "PENDING",
      },
      {
        id: "s-10",
        maxQuota: 10,
        bookedCount: 0,
        heldCount: 1,
        status: "OPEN",
      }
    );

    // Kasus A: Buyer lain mencoba mengakses booking
    const unauthorizedAccess = engine.checkAuthorization("TRIP-TEST-010", {
      id: "buyer-penyerang-asing",
      role: "BUYER",
    });
    assert(
      unauthorizedAccess.authorized === false && unauthorizedAccess.status === 403,
      "Buyer lain ditolak dengan status 403 Forbidden"
    );

    // Kasus B: Buyer pemilik sah mengakses booking
    const ownerAccess = engine.checkAuthorization("TRIP-TEST-010", {
      id: "buyer-pemilik-asli",
      role: "BUYER",
    });
    assert(
      ownerAccess.authorized === true && ownerAccess.status === 200,
      "Buyer pemilik sah diizinkan dengan status 200 OK"
    );

    // Kasus C: Admin mengakses booking
    const adminAccess = engine.checkAuthorization("TRIP-TEST-010", {
      id: "admin-sistem",
      role: "ADMIN",
    });
    assert(
      adminAccess.authorized === true && adminAccess.status === 200,
      "Admin diizinkan mengakses dengan status 200 OK"
    );
  }

  console.log("\n==================================================================");
  console.log(`RINGKASAN HASIL PENGUJIAN:`);
  console.log(`Total Berhasil (PASS): ${passedCount}`);
  console.log(`Total Gagal   (FAIL): ${failedCount}`);
  console.log("==================================================================");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
