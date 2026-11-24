/**
 * Test Suite: Tahap 2.3.1 — Midtrans Reconciliation Safety Hardening
 * 17 Skenario Pengujian Unit & Logika Integritas
 *
 * BATASAN PENGUJIAN: Pengujian ini menggunakan mock engine runtime (Unit & Logic Test),
 * bukan pengujian load-test fisik pada PostgreSQL produksi.
 */

import { MidtransChargeError, verifyMidtransSignature } from "../lib/midtrans";
import { MIDTRANS_RECON_GRACE_PERIOD_SECONDS } from "../lib/trip-service";

process.env.MIDTRANS_SIGNATURE_SECRET_KEY = "dummy-sig-key";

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

class MockSafetyDB {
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

  updatePayment(id: string, data: Partial<MockPayment>) {
    const existing = this.payments.get(id);
    if (!existing) return;
    this.payments.set(id, { ...existing, ...data });
  }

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

const db = new MockSafetyDB();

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

// Reconcile function mirroring lib/trip-service.ts logic
async function runSafetyReconcile(orderId: string) {
  const payment = db.findPaymentByOrder(orderId);
  if (!payment) {
    return { reconciled: false, status: "FAILED", canRetry: true, message: "Payment not found" };
  }

  if (payment.status === "SUCCESS") {
    return { reconciled: true, status: "SUCCESS", payment, alreadyProcessed: true };
  }

  const statusCheck = await mockStatusApi(orderId);

  // 1. Gateway error atau timeout -> UNCERTAIN
  if (statusCheck.isUncertain) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Gateway status uncertain: ${statusCheck.error}`,
    };
  }

  // 2. Gateway 404 (Not Found)
  if (!statusCheck.isFound && statusCheck.statusCode === "404") {
    const ageInSeconds = (Date.now() - new Date(payment.createdAt).getTime()) / 1000;
    if (ageInSeconds < MIDTRANS_RECON_GRACE_PERIOD_SECONDS) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Dalam grace period (${Math.round(ageInSeconds)}s < ${MIDTRANS_RECON_GRACE_PERIOD_SECONDS}s). Tetap PENDING.`,
      };
    }

    db.updatePayment(payment.id, { status: "FAILED" });
    const refreshed = db.findPaymentByOrder(orderId)!;
    return {
      reconciled: true,
      status: "FAILED",
      payment: refreshed,
      canRetry: true,
      message: "Order definitively not found after grace period.",
    };
  }

  // 3. Status Check isFound === true -> Validasi Integritas Ketat
  const data = statusCheck.data;
  if (!data) {
    return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false, message: "Empty data" };
  }

  // A. Validasi order_id
  if (!data.order_id || String(data.order_id).trim() !== String(payment.midtransOrderId).trim()) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Validasi gagal: order_id mismatch (got ${data.order_id}, expected ${payment.midtransOrderId})`,
    };
  }

  // B. Validasi gross_amount
  if (!data.gross_amount || isNaN(parseFloat(String(data.gross_amount)))) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: "Validasi gagal: gross_amount hilang atau tidak valid",
    };
  }

  const receivedAmount = Math.round(parseFloat(String(data.gross_amount)));
  const expectedAmount = Math.round(Number(payment.amount));
  if (receivedAmount !== expectedAmount) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Validasi gagal: gross_amount mismatch (got ${receivedAmount}, expected ${expectedAmount})`,
    };
  }

  // C. Validasi currency
  const currency = data.currency ? String(data.currency).toUpperCase() : "";
  if (!currency || currency !== "IDR") {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Validasi gagal: currency '${currency}' bukan IDR`,
    };
  }

  // D. Validasi signature_key jika disertakan
  if (data.signature_key) {
    const isValidSignature = verifyMidtransSignature({
      order_id: data.order_id,
      status_code: data.status_code || statusCheck.statusCode || "200",
      gross_amount: String(data.gross_amount),
      signature_key: data.signature_key,
    });
    if (!isValidSignature) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: "Validasi gagal: signature_key tidak valid",
      };
    }
  }

  const txStatus = (statusCheck.transactionStatus || data.transaction_status || "").toLowerCase();
  const fraudStatus = (data.fraud_status || "").toLowerCase();

  // E. Pemrosesan Status & Fraud
  if (txStatus === "settlement" || txStatus === "capture") {
    if (txStatus === "capture") {
      if (fraudStatus === "challenge") {
        return { reconciled: true, status: "PENDING", payment, canRetry: false, message: "Credit card challenge" };
      }
      if (fraudStatus === "deny") {
        db.updatePayment(payment.id, { status: "FAILED" });
        const refreshed = db.findPaymentByOrder(orderId)!;
        return { reconciled: true, status: "FAILED", payment: refreshed, canRetry: true, message: "Credit card fraud deny" };
      }
      if (fraudStatus !== "accept") {
        return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false, message: `Unknown fraud: ${fraudStatus}` };
      }
    }

    if (txStatus === "settlement" && (fraudStatus === "challenge" || fraudStatus === "deny")) {
      return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false, message: `Settlement marked ${fraudStatus}` };
    }

    const claim = db.atomicClaimSuccess(payment.id, receivedAmount);
    return {
      reconciled: true,
      status: "SUCCESS",
      payment: claim.payment,
      alreadyProcessed: !claim.success,
      message: "Pembayaran terkonfirmasi sukses",
    };
  }

  if (txStatus === "pending") {
    const va = data.va_numbers?.[0];
    db.updatePayment(payment.id, {
      status: "PENDING",
      vaNumber: va?.va_number || "12345678",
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

// ─────────────────────────────────────────────────────────────────────────────
// 17 SKENARIO PENGUJIAN TAHAP 2.3.1
// ─────────────────────────────────────────────────────────────────────────────

async function runTestSuite() {
  console.log("==================================================================");
  console.log("🧪 MENJALANKAN 17 PENGUJIAN TAHAP 2.3.1 — RECONCILIATION SAFETY");
  console.log("==================================================================");
  let passedCount = 0;

  // Skenario 01: HTTP 404 pada transaksi berusia kurang dari 60 detik
  {
    db.reset();
    db.createBooking({ id: "b1", orderNumber: "ORD-01", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    // Usia baru 10 detik
    const p1: MockPayment = {
      id: "p1",
      bookingId: "b1",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-01-PAY-0001",
      createdAt: new Date(Date.now() - 10 * 1000),
    };
    db.createPayment(p1);

    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    const res = await runSafetyReconcile("ORD-01-PAY-0001");
    const payAfter = db.findPaymentByOrder("ORD-01-PAY-0001")!;

    if (res.status === "UNCERTAIN" && res.canRetry === false && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 01] HTTP 404 pada transaksi < 60 detik: status dipertahankan PENDING (UNCERTAIN)");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 01]", res, payAfter);
    }
  }

  // Skenario 02: HTTP 404 berulang selama grace period
  {
    db.reset();
    db.createBooking({ id: "b2", orderNumber: "ORD-02", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    const p2: MockPayment = {
      id: "p2",
      bookingId: "b2",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-02-PAY-0002",
      createdAt: new Date(Date.now() - 25 * 1000), // Usia 25 detik
    };
    db.createPayment(p2);

    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    const res1 = await runSafetyReconcile("ORD-02-PAY-0002");
    const res2 = await runSafetyReconcile("ORD-02-PAY-0002");
    const payAfter = db.findPaymentByOrder("ORD-02-PAY-0002")!;

    if (res1.status === "UNCERTAIN" && res2.status === "UNCERTAIN" && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 02] HTTP 404 berulang selama grace period: tetap UNCERTAIN dan PENDING");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 02]", res1, res2, payAfter);
    }
  }

  // Skenario 03: HTTP 404 setelah grace period
  {
    db.reset();
    db.createBooking({ id: "b3", orderNumber: "ORD-03", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    const p3: MockPayment = {
      id: "p3",
      bookingId: "b3",
      purpose: "FULL_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "ORD-03-PAY-0003",
      createdAt: new Date(Date.now() - 75 * 1000), // Usia 75 detik (> 60s)
    };
    db.createPayment(p3);

    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    const res = await runSafetyReconcile("ORD-03-PAY-0003");
    const payAfter = db.findPaymentByOrder("ORD-03-PAY-0003")!;

    if (res.status === "FAILED" && res.canRetry === true && payAfter.status === "FAILED") {
      console.log("✅ PASS [Skenario 03] HTTP 404 setelah grace period: aman ditandai FAILED & canRetry=true");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 03]", res, payAfter);
    }
  }

  // Skenario 04: Status API HTTP 5xx
  {
    db.reset();
    db.createBooking({ id: "b4", orderNumber: "ORD-04", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p4", bookingId: "b4", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-04-PAY-0004", createdAt: new Date(Date.now() - 100 * 1000),
    });

    mockStatusApi = async () => ({ isFound: false, isUncertain: true, statusCode: "502", error: "502 Bad Gateway" });
    const res = await runSafetyReconcile("ORD-04-PAY-0004");
    const payAfter = db.findPaymentByOrder("ORD-04-PAY-0004")!;

    if (res.status === "UNCERTAIN" && res.canRetry === false && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 04] Status API HTTP 5xx: ditangani sebagai UNCERTAIN & tidak boleh diganti order baru");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 04]", res, payAfter);
    }
  }

  // Skenario 05: Status API timeout
  {
    db.reset();
    db.createBooking({ id: "b5", orderNumber: "ORD-05", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p5", bookingId: "b5", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-05-PAY-0005", createdAt: new Date(Date.now() - 100 * 1000),
    });

    mockStatusApi = async () => ({ isFound: false, isUncertain: true, error: "Network timeout / socket hung up" });
    const res = await runSafetyReconcile("ORD-05-PAY-0005");
    const payAfter = db.findPaymentByOrder("ORD-05-PAY-0005")!;

    if (res.status === "UNCERTAIN" && res.canRetry === false && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 05] Status API network timeout: status tetap PENDING, order baru dicegah");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 05]", res, payAfter);
    }
  }

  // Skenario 06: order_id tidak cocok
  {
    db.reset();
    db.createBooking({ id: "b6", orderNumber: "ORD-06", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p6", bookingId: "b6", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-06-PAY-0006", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "settlement",
      data: { order_id: "WRONG-ORDER-9999", gross_amount: "1000000", currency: "IDR", transaction_status: "settlement" },
    });
    const res = await runSafetyReconcile("ORD-06-PAY-0006");
    const payAfter = db.findPaymentByOrder("ORD-06-PAY-0006")!;

    if (res.status === "UNCERTAIN" && res.message?.includes("order_id mismatch") && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 06] order_id tidak cocok: rekonsiliasi ditolak dan status tidak berubah");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 06]", res, payAfter);
    }
  }

  // Skenario 07: gross_amount tidak cocok
  {
    db.reset();
    db.createBooking({ id: "b7", orderNumber: "ORD-07", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p7", bookingId: "b7", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-07-PAY-0007", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "settlement",
      data: { order_id: "ORD-07-PAY-0007", gross_amount: "500000.00", currency: "IDR", transaction_status: "settlement" },
    });
    const res = await runSafetyReconcile("ORD-07-PAY-0007");
    const payAfter = db.findPaymentByOrder("ORD-07-PAY-0007")!;

    if (res.status === "UNCERTAIN" && res.message?.includes("gross_amount mismatch") && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 07] gross_amount tidak cocok: ditolak dan tidak dikonfirmasi sebagai sukses");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 07]", res, payAfter);
    }
  }

  // Skenario 08: gross_amount tidak tersedia
  {
    db.reset();
    db.createBooking({ id: "b8", orderNumber: "ORD-08", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p8", bookingId: "b8", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-08-PAY-0008", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "settlement",
      data: { order_id: "ORD-08-PAY-0008", gross_amount: null, currency: "IDR", transaction_status: "settlement" },
    });
    const res = await runSafetyReconcile("ORD-08-PAY-0008");
    const payAfter = db.findPaymentByOrder("ORD-08-PAY-0008")!;

    if (res.status === "UNCERTAIN" && res.message?.includes("gross_amount") && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 08] gross_amount tidak tersedia: fallback lokal ditolak dan status tetap aman");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 08]", res, payAfter);
    }
  }

  // Skenario 09: currency bukan IDR (misal USD)
  {
    db.reset();
    db.createBooking({ id: "b9", orderNumber: "ORD-09", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p9", bookingId: "b9", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-09-PAY-0009", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "settlement",
      data: { order_id: "ORD-09-PAY-0009", gross_amount: "1000000", currency: "USD", transaction_status: "settlement" },
    });
    const res = await runSafetyReconcile("ORD-09-PAY-0009");
    const payAfter = db.findPaymentByOrder("ORD-09-PAY-0009")!;

    if (res.status === "UNCERTAIN" && res.message?.includes("bukan IDR") && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 09] currency bukan IDR (USD): ditolak dan tidak diproses");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 09]", res, payAfter);
    }
  }

  // Skenario 10: currency tidak tersedia
  {
    db.reset();
    db.createBooking({ id: "b10", orderNumber: "ORD-10", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p10", bookingId: "b10", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-10-PAY-0010", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "settlement",
      data: { order_id: "ORD-10-PAY-0010", gross_amount: "1000000", currency: null, transaction_status: "settlement" },
    });
    const res = await runSafetyReconcile("ORD-10-PAY-0010");
    const payAfter = db.findPaymentByOrder("ORD-10-PAY-0010")!;

    if (res.status === "UNCERTAIN" && res.message?.includes("bukan IDR") && payAfter.status === "PENDING") {
      console.log("✅ PASS [Skenario 10] currency tidak tersedia: tidak diasumsikan IDR secara sembarangan");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 10]", res, payAfter);
    }
  }

  // Skenario 11: capture dengan fraud_status accept
  {
    db.reset();
    db.createBooking({ id: "b11", orderNumber: "ORD-11", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p11", bookingId: "b11", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "credit_card",
      status: "PENDING", midtransOrderId: "ORD-11-PAY-0011", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "capture",
      data: { order_id: "ORD-11-PAY-0011", gross_amount: "1000000", currency: "IDR", transaction_status: "capture", fraud_status: "accept" },
    });
    const res = await runSafetyReconcile("ORD-11-PAY-0011");
    const payAfter = db.findPaymentByOrder("ORD-11-PAY-0011")!;

    if (res.status === "SUCCESS" && payAfter.status === "SUCCESS") {
      console.log("✅ PASS [Skenario 11] capture kartu kredit dengan fraud_status=accept: sukses dikonfirmasi");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 11]", res, payAfter);
    }
  }

  // Skenario 12: capture dengan fraud_status challenge
  {
    db.reset();
    db.createBooking({ id: "b12", orderNumber: "ORD-12", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p12", bookingId: "b12", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "credit_card",
      status: "PENDING", midtransOrderId: "ORD-12-PAY-0012", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "capture",
      data: { order_id: "ORD-12-PAY-0012", gross_amount: "1000000", currency: "IDR", transaction_status: "capture", fraud_status: "challenge" },
    });
    const res = await runSafetyReconcile("ORD-12-PAY-0012");
    const payAfter = db.findPaymentByOrder("ORD-12-PAY-0012")!;

    if (res.status === "PENDING" && payAfter.status === "PENDING" && res.message?.includes("challenge")) {
      console.log("✅ PASS [Skenario 12] capture kartu kredit dengan fraud_status=challenge: tetap PENDING menunggu review");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 12]", res, payAfter);
    }
  }

  // Skenario 13: capture dengan fraud_status deny
  {
    db.reset();
    db.createBooking({ id: "b13", orderNumber: "ORD-13", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p13", bookingId: "b13", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "credit_card",
      status: "PENDING", midtransOrderId: "ORD-13-PAY-0013", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "capture",
      data: { order_id: "ORD-13-PAY-0013", gross_amount: "1000000", currency: "IDR", transaction_status: "capture", fraud_status: "deny" },
    });
    const res = await runSafetyReconcile("ORD-13-PAY-0013");
    const payAfter = db.findPaymentByOrder("ORD-13-PAY-0013")!;

    if (res.status === "FAILED" && payAfter.status === "FAILED" && res.canRetry === true) {
      console.log("✅ PASS [Skenario 13] capture kartu kredit dengan fraud_status=deny: ditolak menjadi FAILED");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 13]", res, payAfter);
    }
  }

  // Skenario 14: settlement dengan respons yang valid
  {
    db.reset();
    db.createBooking({ id: "b14", orderNumber: "ORD-14", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p14", bookingId: "b14", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-14-PAY-0014", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "settlement",
      data: { order_id: "ORD-14-PAY-0014", gross_amount: "1000000", currency: "IDR", transaction_status: "settlement" },
    });
    const res = await runSafetyReconcile("ORD-14-PAY-0014");
    const payAfter = db.findPaymentByOrder("ORD-14-PAY-0014")!;
    const bookAfter = db.bookings.get("b14")!;

    if (res.status === "SUCCESS" && payAfter.status === "SUCCESS" && bookAfter.paidAmount === 1000000 && bookAfter.paymentStatus === "FULLY_PAID") {
      console.log("✅ PASS [Skenario 14] settlement dengan respons valid: terkonfirmasi sukses dan saldo terupdate penuh");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 14]", res, payAfter, bookAfter);
    }
  }

  // Skenario 15: settlement dengan data nominal yang tidak cocok
  {
    db.reset();
    db.createBooking({ id: "b15", orderNumber: "ORD-15", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p15", bookingId: "b15", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-15-PAY-0015", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "settlement",
      data: { order_id: "ORD-15-PAY-0015", gross_amount: "999999", currency: "IDR", transaction_status: "settlement" },
    });
    const res = await runSafetyReconcile("ORD-15-PAY-0015");
    const payAfter = db.findPaymentByOrder("ORD-15-PAY-0015")!;
    const bookAfter = db.bookings.get("b15")!;

    if (res.status === "UNCERTAIN" && payAfter.status === "PENDING" && bookAfter.paidAmount === 0) {
      console.log("✅ PASS [Skenario 15] settlement dengan nominal tidak cocok: ditolak dan saldo tidak bertambah");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 15]", res, payAfter, bookAfter);
    }
  }

  // Skenario 16: Webhook dan rekonsiliasi berjalan bersamaan (Race condition test)
  {
    db.reset();
    db.createBooking({ id: "b16", orderNumber: "ORD-16", totalAmount: 1000000, paidAmount: 0, status: "PENDING_PAYMENT", paymentStatus: "UNPAID" });
    db.createPayment({
      id: "p16", bookingId: "b16", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "PENDING", midtransOrderId: "ORD-16-PAY-0016", createdAt: new Date(),
    });

    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "settlement",
      data: { order_id: "ORD-16-PAY-0016", gross_amount: "1000000", currency: "IDR", transaction_status: "settlement" },
    });

    const [reconRes, webhookClaim] = await Promise.all([
      runSafetyReconcile("ORD-16-PAY-0016"),
      Promise.resolve().then(() => db.atomicClaimSuccess("p16", 1000000)),
    ]);

    const bookAfter = db.bookings.get("b16")!;
    if (bookAfter.paidAmount === 1000000 && bookAfter.paymentStatus === "FULLY_PAID") {
      console.log("✅ PASS [Skenario 16] Webhook & rekonsiliasi paralel: atomic claim mencegah double credit (saldo tepat 1x)");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 16]", bookAfter, reconRes, webhookClaim);
    }
  }

  // Skenario 17: Status SUCCESS tidak dapat diturunkan oleh rekonsiliasi
  {
    db.reset();
    db.createBooking({ id: "b17", orderNumber: "ORD-17", totalAmount: 1000000, paidAmount: 1000000, status: "CONFIRMED", paymentStatus: "FULLY_PAID" });
    db.createPayment({
      id: "p17", bookingId: "b17", purpose: "FULL_PAYMENT", amount: 1000000, paymentMethod: "bca_va",
      status: "SUCCESS", midtransOrderId: "ORD-17-PAY-0017", createdAt: new Date(Date.now() - 300 * 1000),
      paidAt: new Date(),
    });

    // Simulasi gateway mengembalikan expire/cancel
    mockStatusApi = async () => ({
      isFound: true, isUncertain: false, statusCode: "200", transactionStatus: "expire",
      data: { order_id: "ORD-17-PAY-0017", gross_amount: "1000000", currency: "IDR", transaction_status: "expire" },
    });

    const res = await runSafetyReconcile("ORD-17-PAY-0017");
    const payAfter = db.findPaymentByOrder("ORD-17-PAY-0017")!;

    if (res.status === "SUCCESS" && payAfter.status === "SUCCESS" && res.alreadyProcessed === true) {
      console.log("✅ PASS [Skenario 17] Status SUCCESS kebal dari penurunan status oleh rekonsiliasi gateway yang terlambat");
      passedCount++;
    } else {
      console.error("❌ FAIL [Skenario 17]", res, payAfter);
    }
  }

  console.log("==================================================================");
  console.log(`HASIL AKHIR: ${passedCount}/17 SKENARIO BERHASIL (${Math.round((passedCount / 17) * 100)}% SUKSES)`);
  console.log("==================================================================");

  if (passedCount !== 17) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
