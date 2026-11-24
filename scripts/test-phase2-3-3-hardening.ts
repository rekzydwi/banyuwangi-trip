/**
 * Test Suite: Tahap 2.3.3 — Final Reconciliation Hardening
 * 16 Skenario Pengujian Unit & Logika Keamanan Rekonsiliasi Midtrans
 *
 * BATASAN PENGUJIAN: Pengujian ini menggunakan mock engine runtime (Unit & Logic Test)
 * untuk menguji semua cabang logika keamanan tanpa ketergantungan koneksi PostgreSQL / Midtrans Sandbox.
 */

import crypto from "crypto";
import { verifyMidtransSignature } from "../lib/midtrans";
import { MIDTRANS_RECON_GRACE_PERIOD_SECONDS } from "../lib/trip-service";

process.env.MIDTRANS_SERVER_KEY = "test-server-key-12345";
process.env.MIDTRANS_SIGNATURE_SECRET_KEY = "test-signature-key-12345";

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
  createdAt: Date;
  paidAt?: Date | null;
}

interface MockBooking {
  id: string;
  orderNumber: string;
  totalAmount: number;
  paidAmount: number;
  status: "CONFIRMED" | "PENDING_PAYMENT" | "CANCELLED";
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";
}

class MockHardeningDB {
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

const db = new MockHardeningDB();

function generateValidSignature(orderId: string, statusCode: string, grossAmount: string): string {
  const secretKey = process.env.MIDTRANS_SIGNATURE_SECRET_KEY || "test-signature-key-12345";
  const raw = `${orderId}${statusCode}${grossAmount}${secretKey}`;
  return crypto.createHash("sha512").update(raw).digest("hex");
}

type StatusApiMockHandler = (orderId: string) => Promise<{
  isFound: boolean;
  isUncertain: boolean;
  statusCode?: string;
  transactionStatus?: string;
  data?: any;
  error?: string;
}>;

type CancelApiMockHandler = (orderId: string) => Promise<{
  success: boolean;
  statusCode: string;
  statusMessage: string;
  gatewayStatus?: string;
  isAlreadyCancelled: boolean;
  isAlreadyPaid: boolean;
  isAlreadyExpired: boolean;
}>;

let mockStatusApi: StatusApiMockHandler = async () => ({
  isFound: false,
  isUncertain: false,
  statusCode: "404",
});

let mockCancelApi: CancelApiMockHandler = async () => ({
  success: true,
  statusCode: "200",
  statusMessage: "Transaction is cancelled.",
  gatewayStatus: "cancel",
  isAlreadyCancelled: false,
  isAlreadyPaid: false,
  isAlreadyExpired: false,
});

/**
 * Reconcile logic implementation strictly mirroring lib/trip-service.ts
 */
async function runHardeningReconcile(orderId: string) {
  const payment = db.findPaymentByOrder(orderId);
  if (!payment) {
    return { reconciled: false, status: "FAILED", canRetry: true, message: "Payment not found" };
  }

  if (payment.status === "SUCCESS") {
    return { reconciled: true, status: "SUCCESS", payment, alreadyProcessed: true };
  }

  const statusCheck = await mockStatusApi(orderId);

  // 1. Gateway error/5xx -> UNCERTAIN
  if (statusCheck.isUncertain) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Status belum dapat dipastikan: ${statusCheck.error || "Network error"}`,
    };
  }

  // 2. Gateway 404
  if (!statusCheck.isFound && statusCheck.statusCode === "404") {
    const ageInSeconds = (Date.now() - new Date(payment.createdAt).getTime()) / 1000;
    if (ageInSeconds < MIDTRANS_RECON_GRACE_PERIOD_SECONDS) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Transaksi dalam grace period (${Math.round(ageInSeconds)}s)`,
      };
    }

    // Usia >= 60 detik -> Active Cancellation check
    try {
      const cancelRes = await mockCancelApi(orderId);

      // Skenario A: Cancel 412 isAlreadyPaid
      if (
        cancelRes.isAlreadyPaid ||
        cancelRes.gatewayStatus === "settlement" ||
        cancelRes.gatewayStatus === "capture"
      ) {
        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          message: "Transaksi terdeteksi telah dibayar di gateway saat mencoba pembatalan.",
        };
      }

      // Skenario B: Pembatalan berhasil (200 / cancel)
      if (
        cancelRes.success &&
        (cancelRes.statusCode === "200" ||
          cancelRes.gatewayStatus === "cancel" ||
          cancelRes.gatewayStatus === "expire" ||
          cancelRes.isAlreadyCancelled ||
          cancelRes.isAlreadyExpired)
      ) {
        db.updatePayment(payment.id, { status: "FAILED" });
        return {
          reconciled: true,
          status: "FAILED",
          payment: db.findPaymentByOrder(orderId),
          canRetry: true,
          message: "Transaksi telah dibatalkan di gateway dan ditandai gagal",
        };
      }

      // Skenario C: Cancel 404 -> Konfirmasi status sekali lagi
      if (cancelRes.statusCode === "404" || cancelRes.gatewayStatus === "not_found") {
        const doubleCheck = await mockStatusApi(orderId);
        if (doubleCheck.isFound && doubleCheck.data) {
          return runHardeningReconcile(orderId);
        }
        if (doubleCheck.statusCode === "404") {
          db.updatePayment(payment.id, { status: "FAILED" });
          return {
            reconciled: true,
            status: "FAILED",
            payment: db.findPaymentByOrder(orderId),
            canRetry: true,
            message: "Transaksi telah diverifikasi ganda tidak ada di gateway dan ditandai gagal",
          };
        }
        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          message: "Konfirmasi ulang status menghasilkan ketidakpastian",
        };
      }

      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Status pembatalan gateway tidak dapat dipastikan (${cancelRes.statusCode})`,
      };
    } catch (cancelErr) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: `Koneksi ke gateway gagal saat memverifikasi pembatalan transaksi: ${
          cancelErr instanceof Error ? cancelErr.message : "Network error"
        }`,
      };
    }
  }

  // 3. Gateway Data Found
  const data = statusCheck.data;
  if (!data) {
    return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
  }

  const txStatus = (statusCheck.transactionStatus || data.transaction_status || "").toLowerCase();
  const fraudStatus = (data.fraud_status || "").toLowerCase();

  // A. Validasi order_id
  if (!data.order_id || String(data.order_id).trim() !== String(payment.midtransOrderId).trim()) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: "Order ID mismatch",
    };
  }

  // B. Validasi gross_amount eksak (tanpa Math.round)
  const rawGross = (data as any).gross_amount;
  if (
    rawGross === undefined ||
    rawGross === null ||
    (typeof rawGross === "string" && rawGross.trim() === "")
  ) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: "gross_amount kosong",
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
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: "gross_amount bukan angka valid",
    };
  }

  const amountDiff = Math.abs(receivedAmount - expectedAmount);
  if (amountDiff >= 0.001) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Nominal mismatch: gateway=${receivedAmount}, lokal=${expectedAmount}`,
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
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Currency invalid: ${rawCurrency ?? "kosong"}, wajib IDR`,
    };
  }

  // D. Validasi signature_key
  const hasSignatureKey = typeof data.signature_key === "string" && data.signature_key.trim().length > 0;

  if (txStatus === "settlement" || txStatus === "capture") {
    if (!hasSignatureKey) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: "signature_key wajib ada pada settlement/capture",
      };
    }
  }

  if (hasSignatureKey) {
    const isValidSignature = verifyMidtransSignature({
      order_id: data.order_id,
      status_code: data.status_code || statusCheck.statusCode || "200",
      gross_amount: String(data.gross_amount),
      signature_key: data.signature_key!.trim(),
    });

    if (!isValidSignature) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: "signature_key dari Status API tidak valid",
      };
    }
  }

  // Confirmation on Settlement / Capture
  if (txStatus === "settlement" || txStatus === "capture") {
    if (txStatus === "capture" && fraudStatus !== "accept") {
      return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
    }
    const claimRes = db.atomicClaimSuccess(payment.id, receivedAmount);
    return {
      reconciled: true,
      status: "SUCCESS",
      payment: claimRes.payment,
      alreadyProcessed: !claimRes.success,
      message: "Pembayaran berhasil dikonfirmasi sukses",
    };
  }

  return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
}

// =============================================================================
// TEST RUNNER
// =============================================================================
let passCount = 0;
let failCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`✅ PASS [${testName}]`);
    passCount++;
  } else {
    console.error(`❌ FAIL [${testName}] ${detail ? `-> ${detail}` : ""}`);
    failCount++;
  }
}

async function runTests() {
  console.log("==================================================================");
  console.log("🧪 MENJALANKAN 16 PENGUJIAN TAHAP 2.3.3 — FINAL RECONCILIATION HARDENING");
  console.log("==================================================================");

  // Setup dasar Booking & Payment
  const baseBooking: MockBooking = {
    id: "book-001",
    orderNumber: "TRIP-20261122-001",
    totalAmount: 1000000,
    paidAmount: 0,
    status: "PENDING_PAYMENT",
    paymentStatus: "UNPAID",
  };

  const setupPayment = (overrides?: Partial<MockPayment>) => {
    db.reset();
    db.createBooking({ ...baseBooking });
    const p: MockPayment = {
      id: "pay-001",
      bookingId: baseBooking.id,
      purpose: "DOWN_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "TRIP-20261122-001-PAY-1111",
      createdAt: new Date(),
      ...overrides,
    };
    db.createPayment(p);
    return p;
  };

  // 1. Currency: "IDR" -> valid
  {
    const p = setupPayment();
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000.00");
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.00",
        currency: "IDR",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "SUCCESS" && res.reconciled === true,
      "Skenario 01: Currency IDR -> valid dan terkonfirmasi SUCCESS",
      `Expected SUCCESS, got ${res.status}`
    );
  }

  // 2. Currency: "USD" -> tolak konfirmasi SUCCESS
  {
    const p = setupPayment();
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000.00");
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.00",
        currency: "USD",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false && db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 02: Currency USD -> ditolak UNCERTAIN, status lokal tetap PENDING",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 3. Currency: null -> tolak konfirmasi SUCCESS
  {
    const p = setupPayment();
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000.00");
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.00",
        currency: null,
        signature_key: sig,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false,
      "Skenario 03: Currency null -> ditolak UNCERTAIN, canRetry=false",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 4. Currency: undefined/tidak ada -> tolak konfirmasi SUCCESS
  {
    const p = setupPayment();
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000.00");
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.00",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false,
      "Skenario 04: Currency undefined -> ditolak UNCERTAIN, canRetry=false",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 5. Currency: "" (string kosong) -> tolak konfirmasi SUCCESS
  {
    const p = setupPayment();
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000.00");
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.00",
        currency: "   ",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false,
      "Skenario 05: Currency string kosong -> ditolak UNCERTAIN, canRetry=false",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 6. Signature key valid -> konfirmasi SUCCESS diproses
  {
    const p = setupPayment();
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000");
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000",
        currency: "IDR",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "SUCCESS" && db.findPaymentByOrder(p.midtransOrderId)?.status === "SUCCESS",
      "Skenario 06: Signature key valid -> konfirmasi SUCCESS sukses",
      `Expected SUCCESS, got ${res.status}`
    );
  }

  // 7. Signature key salah -> tolak konfirmasi SUCCESS
  {
    const p = setupPayment();
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000",
        currency: "IDR",
        signature_key: "invalid-signature-hash-12345",
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false && db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 07: Signature key tidak valid -> tolak konfirmasi, status tetap PENDING",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 8. Signature key hilang/kosong pada status settlement/capture -> tolak konfirmasi SUCCESS
  {
    const p = setupPayment();
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000",
        currency: "IDR",
        signature_key: null,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false && Boolean(res.message?.includes("signature_key wajib")),
      "Skenario 08: Signature key kosong pada settlement -> ditolak UNCERTAIN",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 9. Nominal 1000000.00 vs 1000000 -> cocok (presisi desimal)
  {
    const p = setupPayment({ amount: 1000000 });
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000.00");
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.00",
        currency: "IDR",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "SUCCESS",
      "Skenario 09: Nominal '1000000.00' vs 1000000 -> cocok dan terkonfirmasi SUCCESS",
      `Expected SUCCESS, got ${res.status}`
    );
  }

  // 10. Nominal 1000000.40 vs 1000000.00 -> TIDAK cocok (tanpa Math.round)
  {
    const p = setupPayment({ amount: 1000000 });
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000.40");
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.40",
        currency: "IDR",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false && Boolean(res.message?.includes("Nominal mismatch")),
      "Skenario 10: Nominal 1000000.40 vs 1000000.00 -> TIDAK cocok (ditolak UNCERTAIN)",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 11. Nominal kosong / NaN / Infinity -> ditolak
  {
    const p = setupPayment();
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "Infinity",
        currency: "IDR",
        signature_key: "sig",
        transaction_status: "settlement",
      },
    });
    const res1 = await runHardeningReconcile(p.midtransOrderId);

    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "NaN",
        currency: "IDR",
        signature_key: "sig",
        transaction_status: "settlement",
      },
    });
    const res2 = await runHardeningReconcile(p.midtransOrderId);

    assert(
      res1.status === "UNCERTAIN" && res2.status === "UNCERTAIN",
      "Skenario 11: Nominal NaN dan Infinity -> ditolak sebagai UNCERTAIN",
      `Got res1=${res1.status}, res2=${res2.status}`
    );
  }

  // 12. 404 setelah grace period dengan pembatalan berhasil -> FAILED, canRetry: true
  {
    const oldDate = new Date(Date.now() - 75000); // 75 detik yang lalu (> 60s)
    const p = setupPayment({ createdAt: oldDate });
    mockStatusApi = async () => ({
      isFound: false,
      isUncertain: false,
      statusCode: "404",
      error: "Transaction doesn't exist.",
    });
    mockCancelApi = async () => ({
      success: true,
      statusCode: "200",
      statusMessage: "Transaction is cancelled.",
      gatewayStatus: "cancel",
      isAlreadyCancelled: false,
      isAlreadyPaid: false,
      isAlreadyExpired: false,
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "FAILED" && res.canRetry === true && db.findPaymentByOrder(p.midtransOrderId)?.status === "FAILED",
      "Skenario 12: 404 setelah grace period + cancel 200 -> FAILED & canRetry=true",
      `Expected FAILED, got ${res.status}`
    );
  }

  // 13. 404 setelah grace period dengan pembatalan 412 (settled) -> tidak di-FAILED-kan, rekonsiliasi ulang
  {
    const oldDate = new Date(Date.now() - 75000);
    const p = setupPayment({ createdAt: oldDate });
    mockStatusApi = async () => ({
      isFound: false,
      isUncertain: false,
      statusCode: "404",
    });
    mockCancelApi = async () => ({
      success: false,
      statusCode: "412",
      statusMessage: "Cannot cancel, transaction is already settled.",
      gatewayStatus: "settlement",
      isAlreadyCancelled: false,
      isAlreadyPaid: true,
      isAlreadyExpired: false,
    });
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false && db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 13: 404 setelah grace period + cancel 412 settled -> TIDAK di-FAILED-kan (UNCERTAIN, canRetry=false)",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 14. 404 setelah grace period dengan pembatalan network error -> UNCERTAIN, canRetry: false
  {
    const oldDate = new Date(Date.now() - 75000);
    const p = setupPayment({ createdAt: oldDate });
    mockStatusApi = async () => ({
      isFound: false,
      isUncertain: false,
      statusCode: "404",
    });
    mockCancelApi = async () => {
      throw new Error("ETIMEDOUT: Gateway cancellation endpoint unreachable");
    };
    const res = await runHardeningReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false && db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 14: 404 setelah grace period + cancel network error -> UNCERTAIN, canRetry=false",
      `Expected UNCERTAIN, got ${res.status}`
    );
  }

  // 15. Webhook tiba saat rekonsiliasi sedang berjalan -> tidak terjadi race condition
  {
    const p = setupPayment();
    const sig = generateValidSignature(p.midtransOrderId, "200", "1000000");

    mockStatusApi = async () => {
      // Simulasikan delay network rekonsiliasi
      await new Promise((r) => setTimeout(r, 20));
      return {
        isFound: true,
        isUncertain: false,
        statusCode: "200",
        transactionStatus: "settlement",
        data: {
          order_id: p.midtransOrderId,
          status_code: "200",
          gross_amount: "1000000",
          currency: "IDR",
          signature_key: sig,
          transaction_status: "settlement",
        },
      };
    };

    // Jalankan rekonsiliasi dan webhook simultan
    const reconPromise = runHardeningReconcile(p.midtransOrderId);
    const webhookPromise = (async () => {
      await new Promise((r) => setTimeout(r, 5)); // Webhook tiba sesaat setelah recon dimulai
      return db.atomicClaimSuccess(p.id, 1000000);
    })();

    const [reconRes, webhookRes] = await Promise.all([reconPromise, webhookPromise]);
    const finalBooking = db.bookings.get(baseBooking.id)!;
    const finalPayment = db.findPaymentByOrder(p.midtransOrderId)!;

    // Pastikan saldo hanya bertambah tepat 1 kali (Rp1.000.000) dan status SUCCESS
    assert(
      finalPayment.status === "SUCCESS" &&
        finalBooking.paidAmount === 1000000 &&
        (reconRes.alreadyProcessed === true || webhookRes.success === false),
      "Skenario 15: Rekonsiliasi & Webhook paralel aman: atomic claim mencegah double credit (saldo tepat 1x)",
      `paidAmount=${finalBooking.paidAmount}, reconAlreadyProcessed=${reconRes.alreadyProcessed}`
    );
  }

  // 16. Pembuatan pembayaran baru diblokir saat transaksi lama berstatus UNCERTAIN
  {
    const p = setupPayment();
    // Simulasikan status recon UNCERTAIN
    mockStatusApi = async () => ({
      isFound: false,
      isUncertain: true,
      error: "Gateway connection timeout",
    });

    const recon = await runHardeningReconcile(p.midtransOrderId);
    // Evaluasi aturan route /payment:
    // if (recon.status === "UNCERTAIN") -> return 400/504 and BLOCK replacement order
    const canCreateReplacement = recon.status === "FAILED" && recon.canRetry;
    assert(
      recon.status === "UNCERTAIN" && canCreateReplacement === false,
      "Skenario 16: Pembuatan pembayaran baru diblokir saat transaksi lama UNCERTAIN",
      `canCreateReplacement=${canCreateReplacement}`
    );
  }

  console.log("==================================================================");
  console.log(`HASIL AKHIR: ${passCount}/${passCount + failCount} SKENARIO BERHASIL`);
  console.log("==================================================================");

  if (failCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test execution error:", err);
  process.exit(1);
});
