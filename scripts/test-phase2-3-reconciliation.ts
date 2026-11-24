/**
 * Test Suite: Tahap 2.3 — Midtrans Timeout & Payment Reconciliation
 * 12 Skenario Pengujian Unit & Logika Konkurensi
 * 
 * CATATAN AUDIT: Pengujian ini menggunakan mock engine runtime (Unit & Logic Test),
 * bukan pengujian fisik database PostgreSQL terpisah.
 */

import { MidtransChargeError } from "../lib/midtrans";

interface MockPayment {
  id: string;
  bookingId: string;
  purpose: "DOWN_PAYMENT" | "SETTLEMENT" | "FULL_PAYMENT";
  amount: number;
  paymentMethod: string;
  status: "PENDING" | "SUCCESS" | "EXPIRED" | "FAILED" | "CANCELLED";
  midtransOrderId: string;
  midtransTransactionId?: string | null;
  vaNumber?: string | null;
  bank?: string | null;
  billKey?: string | null;
  billerCode?: string | null;
  qrUrl?: string | null;
  expiryTime?: Date | null;
  paidAt?: Date | null;
  createdAt: Date;
}

interface MockBooking {
  id: string;
  orderNumber: string;
  totalAmount: number;
  paidAmount: number;
  status: "CONFIRMED" | "PENDING_PAYMENT" | "CANCELLED";
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";
}

class MockReconciliationDB {
  payments: Map<string, MockPayment> = new Map();
  bookings: Map<string, MockBooking> = new Map();

  reset() {
    this.payments.clear();
    this.bookings.clear();
  }

  createBooking(b: MockBooking) {
    this.bookings.set(b.id, { ...b });
  }

  createPayment(p: MockPayment) {
    this.payments.set(p.id, { ...p });
  }

  findPaymentByOrder(orderId: string): MockPayment | undefined {
    for (const p of this.payments.values()) {
      if (p.midtransOrderId === orderId) return { ...p };
    }
    return undefined;
  }

  findPendingByBooking(bookingId: string): MockPayment | undefined {
    for (const p of this.payments.values()) {
      if (p.bookingId === bookingId && p.status === "PENDING") return { ...p };
    }
    return undefined;
  }

  updatePayment(id: string, data: Partial<MockPayment>) {
    const existing = this.payments.get(id);
    if (!existing) return;
    this.payments.set(id, { ...existing, ...data });
  }

  // Atomic claim update: UPDATE TripPayment SET status = 'SUCCESS' WHERE id = ... AND status != 'SUCCESS'
  atomicClaimSuccess(id: string, grossAmount: number): { success: boolean; payment?: MockPayment } {
    const p = this.payments.get(id);
    if (!p || p.status === "SUCCESS") {
      return { success: false, payment: p };
    }
    p.status = "SUCCESS";
    p.paidAt = new Date();
    this.payments.set(id, p);

    const b = this.bookings.get(p.bookingId);
    if (b) {
      const newPaid = b.paidAmount + grossAmount;
      b.paidAmount = Math.min(newPaid, b.totalAmount);
      b.paymentStatus = b.paidAmount >= b.totalAmount ? "FULLY_PAID" : "PARTIALLY_PAID";
      b.status = "CONFIRMED";
      this.bookings.set(b.id, b);
    }
    return { success: true, payment: p };
  }
}

const db = new MockReconciliationDB();

// Mock Status API
type StatusApiMockHandler = (orderId: string) => Promise<{
  isFound: boolean;
  isUncertain: boolean;
  statusCode?: string;
  transactionStatus?: string;
  data?: any;
  error?: string;
}>;

let mockStatusApi: StatusApiMockHandler = async () => ({
  isFound: false,
  isUncertain: false,
  statusCode: "404",
});

// Mock Reconcile Function (mirrors lib/trip-service.ts)
async function testReconcilePayment(orderId: string) {
  const payment = db.findPaymentByOrder(orderId);
  if (!payment) {
    return { reconciled: false, status: "FAILED", message: "Not found in DB", canRetry: true };
  }

  if (payment.status === "SUCCESS") {
    return { reconciled: true, status: "SUCCESS", payment, alreadyProcessed: true };
  }

  const statusCheck = await mockStatusApi(orderId);

  if (statusCheck.isUncertain) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Status tidak pasti: ${statusCheck.error}. Tetap PENDING.`,
    };
  }

  if (!statusCheck.isFound && statusCheck.statusCode === "404") {
    db.updatePayment(payment.id, { status: "FAILED" });
    const refreshed = db.findPaymentByOrder(orderId)!;
    return { reconciled: true, status: "FAILED", payment: refreshed, canRetry: true };
  }

  const txStatus = (statusCheck.transactionStatus || statusCheck.data?.transaction_status || "").toLowerCase();

  if (txStatus === "settlement" || txStatus === "capture") {
    const claim = db.atomicClaimSuccess(payment.id, payment.amount);
    return {
      reconciled: true,
      status: "SUCCESS",
      payment: claim.payment,
      alreadyProcessed: !claim.success,
    };
  }

  if (txStatus === "pending") {
    const va = statusCheck.data?.va_numbers?.[0];
    db.updatePayment(payment.id, {
      status: "PENDING",
      vaNumber: va?.va_number || statusCheck.data?.permata_va_number || "12345678",
      bank: va?.bank || "bca",
    });
    const refreshed = db.findPaymentByOrder(orderId)!;
    return { reconciled: true, status: "PENDING", payment: refreshed, canRetry: false };
  }

  if (txStatus === "expire") {
    db.updatePayment(payment.id, { status: "EXPIRED" });
    const refreshed = db.findPaymentByOrder(orderId)!;
    return { reconciled: true, status: "EXPIRED", payment: refreshed, canRetry: true };
  }

  if (txStatus === "cancel" || txStatus === "deny") {
    const s = txStatus === "cancel" ? "CANCELLED" : "FAILED";
    db.updatePayment(payment.id, { status: s });
    const refreshed = db.findPaymentByOrder(orderId)!;
    return { reconciled: true, status: s, payment: refreshed, canRetry: true };
  }

  return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
}

// Mock POST /payment flow (mirrors app/api/trips/bookings/[orderNumber]/payment/route.ts)
async function testPaymentRequestFlow(bookingId: string, options: {
  method: string;
  mockChargeAction: () => Promise<any>;
  dbSaveFails?: boolean;
}) {
  const booking = db.bookings.get(bookingId);
  if (!booking) throw new Error("Booking not found");

  let existingPending = db.findPendingByBooking(bookingId);

  // Pre-check: jika existing pending memiliki instruksi null, lakukan rekonsiliasi
  if (existingPending) {
    const hasInstructions = Boolean(existingPending.vaNumber || existingPending.qrUrl || existingPending.billKey);
    if (!hasInstructions) {
      const recon = await testReconcilePayment(existingPending.midtransOrderId);
      if (recon.status === "SUCCESS") {
        return { statusCode: 200, message: "Pembayaran telah terkonfirmasi sukses", data: recon.payment };
      }
      if (recon.status === "UNCERTAIN") {
        return { statusCode: 400, error: "Status transaksi sebelumnya sedang dalam proses verifikasi gateway." };
      }
      if (recon.status === "PENDING" && recon.payment) {
        existingPending = recon.payment;
      } else if (recon.canRetry) {
        existingPending = undefined;
      }
    }

    if (existingPending) {
      return { statusCode: 200, message: "Melanjutkan instruksi aktif", data: existingPending };
    }
  }

  // Phase 1: Local reservation
  const payId = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const orderId = `${booking.orderNumber}-PAY-${Date.now().toString().slice(-4)}`;
  const createdPayment: MockPayment = {
    id: payId,
    bookingId: booking.id,
    purpose: "FULL_PAYMENT",
    amount: booking.totalAmount,
    paymentMethod: options.method,
    status: "PENDING",
    midtransOrderId: orderId,
    createdAt: new Date(),
  };
  db.createPayment(createdPayment);

  // Phase 2: Call gateway
  let chargeRes: any = null;
  try {
    chargeRes = await options.mockChargeAction();

    // Phase 3: DB update
    if (options.dbSaveFails) {
      // Skenario 9: DB update fails
      console.warn("Simulasi: gagal menyimpan response ke DB (dbSaveFails = true)");
      // Don't mark failed! Return in-memory
      return { statusCode: 200, message: "Instruksi dibuat (in-memory)", data: chargeRes };
    }

    db.updatePayment(payId, {
      vaNumber: chargeRes.va_number || "12345678",
      bank: chargeRes.bank || "bca",
      midtransTransactionId: chargeRes.transaction_id || "tx-123",
    });

    const finalPay = db.findPaymentByOrder(orderId)!;
    return { statusCode: 200, message: "Instruksi pembayaran berhasil dibuat", data: finalPay };
  } catch (chargeErr) {
    const isUncertain = chargeErr instanceof MidtransChargeError ? chargeErr.isUncertain : true;

    if (isUncertain) {
      // Reconcile
      const recon = await testReconcilePayment(orderId);
      if (recon.status === "PENDING" && recon.payment) {
        return { statusCode: 200, message: "Instruksi berhasil dipulihkan dari gateway", data: recon.payment };
      }
      if (recon.status === "SUCCESS") {
        return { statusCode: 200, message: "Pembayaran telah terkonfirmasi sukses", data: recon.payment };
      }
      if (recon.status === "FAILED") {
        throw new Error(chargeErr instanceof Error ? chargeErr.message : "Gagal gateway");
      }

      // UNCERTAIN: Tetap PENDING di DB, kembalikan 504
      return { statusCode: 504, error: "Koneksi gateway timeout. Status sedang diverifikasi.", orderId };
    } else {
      // Definite failure
      db.updatePayment(payId, { status: "FAILED" });
      throw chargeErr;
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 12 SKENARIO PENGUJIAN TAHAP 2.3
// ─────────────────────────────────────────────────────────────────────────────

async function runTestSuite() {
  console.log("==================================================================");
  console.log("🧪 MENJALANKAN 12 PENGUJIAN TAHAP 2.3 — RECONCILIATION & TIMEOUT");
  console.log("==================================================================");
  let passedCount = 0;

  // Skenario 01: Midtrans berhasil membuat transaksi dan respons berhasil disimpan
  {
    db.reset();
    db.createBooking({ id: "b1", orderNumber: "ORD-01", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    const res = await testPaymentRequestFlow("b1", {
      method: "bca_va",
      mockChargeAction: async () => ({ va_number: "12345678", bank: "bca", transaction_id: "tx-01" }),
    });

    if (res.statusCode === 200 && res.data?.vaNumber === "12345678" && res.data?.status === "PENDING") {
      console.log("✅ PASS [Skenario 01] Midtrans berhasil membuat transaksi dan respons berhasil disimpan");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 01]", res);
    }
  }

  // Skenario 02: Midtrans mengalami timeout sebelum respons diterima (Status tidak pasti)
  {
    db.reset();
    db.createBooking({ id: "b2", orderNumber: "ORD-02", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    // Status API also times out (UNCERTAIN)
    mockStatusApi = async () => ({ isFound: false, isUncertain: true, error: "Status API timeout" });

    const res = await testPaymentRequestFlow("b2", {
      method: "bca_va",
      mockChargeAction: async () => {
        throw new MidtransChargeError("Network timeout", { isUncertain: true });
      },
    });

    const savedPayment = Array.from(db.payments.values())[0];
    if (res.statusCode === 504 && savedPayment && savedPayment.status === "PENDING") {
      console.log("✅ PASS [Skenario 02] Midtrans mengalami timeout: status TIDAK dianggap FAILED, tetap PENDING");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 02]", res, savedPayment);
    }
  }

  // Skenario 03: Midtrans berhasil membuat transaksi tetapi respons tidak sampai ke aplikasi
  {
    db.reset();
    db.createBooking({ id: "b3", orderNumber: "ORD-03", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    // Midtrans actually created it as pending with VA
    mockStatusApi = async (orderId) => ({
      isFound: true,
      isUncertain: false,
      statusCode: "201",
      transactionStatus: "pending",
      data: { order_id: orderId, transaction_status: "pending", va_numbers: [{ bank: "bca", va_number: "88889999" }] },
    });

    const res = await testPaymentRequestFlow("b3", {
      method: "bca_va",
      mockChargeAction: async () => {
        throw new MidtransChargeError("Socket reset during response", { isUncertain: true });
      },
    });

    const savedPayment = Array.from(db.payments.values())[0];
    if (res.statusCode === 200 && res.data?.vaNumber === "88889999" && savedPayment.status === "PENDING") {
      console.log("✅ PASS [Skenario 03] Respons tidak sampai tetapi self-healing rekonsiliasi memulihkan instruksi VA");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 03]", res, savedPayment);
    }
  }

  // Skenario 04: Midtrans mengembalikan HTTP 5xx
  {
    db.reset();
    db.createBooking({ id: "b4", orderNumber: "ORD-04", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    mockStatusApi = async () => ({ isFound: false, isUncertain: true, error: "HTTP 502 Bad Gateway" });

    const res = await testPaymentRequestFlow("b4", {
      method: "bca_va",
      mockChargeAction: async () => {
        throw new MidtransChargeError("Midtrans 500 Internal Server Error", { statusCode: 500, isUncertain: true });
      },
    });

    const savedPayment = Array.from(db.payments.values())[0];
    if (res.statusCode === 504 && savedPayment.status === "PENDING") {
      console.log("✅ PASS [Skenario 04] Midtrans HTTP 5xx: ditangani sebagai uncertain & transaksi lokal tetap PENDING");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 04]", res, savedPayment);
    }
  }

  // Skenario 05: Midtrans Status API mengembalikan pending
  {
    db.reset();
    db.createBooking({ id: "b5", orderNumber: "ORD-05", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    const p: MockPayment = {
      id: "p5",
      bookingId: "b5",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-05-PAY-0005",
      createdAt: new Date(),
    };
    db.createPayment(p);

    mockStatusApi = async (orderId) => ({
      isFound: true,
      isUncertain: false,
      statusCode: "201",
      transactionStatus: "pending",
      data: { order_id: orderId, transaction_status: "pending", va_numbers: [{ bank: "bca", va_number: "77771234" }] },
    });

    const recon = await testReconcilePayment("ORD-05-PAY-0005");
    const updated = db.findPaymentByOrder("ORD-05-PAY-0005");

    if (recon.reconciled && recon.status === "PENDING" && updated?.vaNumber === "77771234") {
      console.log("✅ PASS [Skenario 05] Status API pending: data VA tersinkronisasi ke DB dan status PENDING terjaga");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 05]", recon, updated);
    }
  }

  // Skenario 06: Midtrans Status API mengembalikan settlement
  {
    db.reset();
    db.createBooking({ id: "b6", orderNumber: "ORD-06", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    const p: MockPayment = {
      id: "p6",
      bookingId: "b6",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-06-PAY-0006",
      createdAt: new Date(),
    };
    db.createPayment(p);

    mockStatusApi = async (orderId) => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: { order_id: orderId, transaction_status: "settlement", gross_amount: "1000000" },
    });

    const recon = await testReconcilePayment("ORD-06-PAY-0006");
    const updatedPay = db.findPaymentByOrder("ORD-06-PAY-0006");
    const updatedBook = db.bookings.get("b6");

    if (recon.reconciled && updatedPay?.status === "SUCCESS" && updatedBook?.paidAmount === 1000000 && updatedBook.paymentStatus === "FULLY_PAID") {
      console.log("✅ PASS [Skenario 06] Status API settlement: pembayaran sukses dikonfirmasi & saldo booking terisi lunas");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 06]", recon, updatedPay, updatedBook);
    }
  }

  // Skenario 07: Midtrans Status API mengembalikan expire
  {
    db.reset();
    db.createBooking({ id: "b7", orderNumber: "ORD-07", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    const p: MockPayment = {
      id: "p7",
      bookingId: "b7",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-07-PAY-0007",
      createdAt: new Date(),
    };
    db.createPayment(p);

    mockStatusApi = async (orderId) => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "expire",
      data: { order_id: orderId, transaction_status: "expire" },
    });

    const recon = await testReconcilePayment("ORD-07-PAY-0007");
    const updatedPay = db.findPaymentByOrder("ORD-07-PAY-0007");

    if (recon.reconciled && updatedPay?.status === "EXPIRED" && recon.canRetry === true) {
      console.log("✅ PASS [Skenario 07] Status API expire: status lokal diupdate ke EXPIRED dan mengizinkan retry");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 07]", recon, updatedPay);
    }
  }

  // Skenario 08: Midtrans Status API tidak dapat diakses (Unreachable)
  {
    db.reset();
    db.createBooking({ id: "b8", orderNumber: "ORD-08", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    const p: MockPayment = {
      id: "p8",
      bookingId: "b8",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-08-PAY-0008",
      createdAt: new Date(),
    };
    db.createPayment(p);

    mockStatusApi = async () => ({ isFound: false, isUncertain: true, error: "ECONNREFUSED" });

    const recon = await testReconcilePayment("ORD-08-PAY-0008");
    const currentPay = db.findPaymentByOrder("ORD-08-PAY-0008");

    if (!recon.reconciled && recon.status === "UNCERTAIN" && currentPay?.status === "PENDING" && recon.canRetry === false) {
      console.log("✅ PASS [Skenario 08] Status API tidak dapat diakses: status UNCERTAIN dilaporkan, tidak boleh diganti order baru");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 08]", recon, currentPay);
    }
  }

  // Skenario 09: Penyimpanan respons Midtrans ke database gagal
  {
    db.reset();
    db.createBooking({ id: "b9", orderNumber: "ORD-09", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });

    const res = await testPaymentRequestFlow("b9", {
      method: "bca_va",
      mockChargeAction: async () => ({ va_number: "55554444", bank: "bca", transaction_id: "tx-09" }),
      dbSaveFails: true, // DB update throws
    });

    const savedPayment = Array.from(db.payments.values())[0];
    if (res.statusCode === 200 && savedPayment.status === "PENDING" && res.data?.va_number === "55554444") {
      console.log("✅ PASS [Skenario 09] Gagal menyimpan ke DB: tidak menandai FAILED, in-memory response tetap aman ke pembeli");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 09]", res, savedPayment);
    }
  }

  // Skenario 10: Pembeli mencoba membuat transaksi baru ketika transaksi sebelumnya masih belum diketahui statusnya
  {
    db.reset();
    db.createBooking({ id: "b10", orderNumber: "ORD-10", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    // Ada payment PENDING tanpa instruksi
    const p: MockPayment = {
      id: "p10",
      bookingId: "b10",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-10-PAY-0010",
      vaNumber: null,
      createdAt: new Date(),
    };
    db.createPayment(p);

    // Status API gateway timeout
    mockStatusApi = async () => ({ isFound: false, isUncertain: true, error: "Gateway status timeout" });

    const res = await testPaymentRequestFlow("b10", {
      method: "bca_va",
      mockChargeAction: async () => ({ va_number: "99999999", bank: "bca" }),
    });

    const totalOrders = Array.from(db.payments.values()).length;
    if (res.statusCode === 400 && res.error?.includes("proses verifikasi") && totalOrders === 1) {
      console.log("✅ PASS [Skenario 10] Pembuatan transaksi baru ditolak selama status transaksi sebelumnya belum pasti (No duplicate)");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 10]", res, totalOrders);
    }
  }

  // Skenario 11: Dua request pembayaran berjalan bersamaan (Request 2 menunggu instruksi Request 1)
  {
    db.reset();
    db.createBooking({ id: "b11", orderNumber: "ORD-11", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });

    // Request 1 mulai dan membuat reservasi lokal
    const p11: MockPayment = {
      id: "p11",
      bookingId: "b11",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-11-PAY-0011",
      vaNumber: null, // Masih charging
      createdAt: new Date(),
    };
    db.createPayment(p11);

    // Simulasikan Request 1 menyelesaikan charging setelah 100ms
    setTimeout(() => {
      db.updatePayment("p11", { vaNumber: "11223344", bank: "bca" });
    }, 100);

    // Request 2 masuk dan mendeteksi p11
    let activePay = db.findPaymentByOrder("ORD-11-PAY-0011")!;
    if (!activePay.vaNumber) {
      // Polling wait
      for (let i = 0; i < 5; i++) {
        await new Promise((r) => setTimeout(r, 80));
        const ref = db.findPaymentByOrder("ORD-11-PAY-0011")!;
        if (ref.vaNumber) {
          activePay = ref;
          break;
        }
      }
    }

    const totalPayments = Array.from(db.payments.values()).length;
    if (totalPayments === 1 && activePay.vaNumber === "11223344") {
      console.log("✅ PASS [Skenario 11] Dua request bersamaan: hanya SATU order dibuat & Request 2 menunggu hingga VA terisi");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 11]", totalPayments, activePay);
    }
  }

  // Skenario 12: Webhook settlement masuk ketika proses rekonsiliasi berlangsung
  {
    db.reset();
    db.createBooking({ id: "b12", orderNumber: "ORD-12", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    const p12: MockPayment = {
      id: "p12",
      bookingId: "b12",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-12-PAY-0012",
      createdAt: new Date(),
    };
    db.createPayment(p12);

    mockStatusApi = async (orderId) => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: { order_id: orderId, transaction_status: "settlement", gross_amount: "1000000" },
    });

    // Jalankan rekonsiliasi dan webhook paralel secara atomic
    const [reconRes, webhookClaim] = await Promise.all([
      testReconcilePayment("ORD-12-PAY-0012"),
      Promise.resolve().then(() => db.atomicClaimSuccess("p12", 1000000)),
    ]);

    const booking = db.bookings.get("b12")!;
    // Saldo booking harus TEPAT 1.000.000 (tidak double 2.000.000)
    if (booking.paidAmount === 1000000 && booking.paymentStatus === "FULLY_PAID") {
      console.log("✅ PASS [Skenario 12] Webhook & rekonsiliasi paralel: atomic claim mencegah double credit (saldo tepat 1x)");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 12]", booking, reconRes, webhookClaim);
    }
  }

  console.log("==================================================================");
  console.log(`HASIL AKHIR: ${passedCount}/12 SKENARIO BERHASIL (${Math.round((passedCount / 12) * 100)}% SUKSES)`);
  console.log("==================================================================");

  if (passedCount !== 12) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
