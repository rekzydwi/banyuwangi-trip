/**
 * Test Suite: Tahap 2.3.5 — Final Security Review Sebelum Midtrans Sandbox
 * 12 Skenario Pengujian Unit & Logika Keamanan
 *
 * BATASAN PENGUJIAN: Pengujian ini menggunakan mock engine runtime (Unit & Logic Test)
 * untuk memverifikasi rotasi key, penanganan HTTP 412 via Status API, representasi nominal aman,
 * dan immutabilitas status SUCCESS.
 */

import crypto from "crypto";
import {
  verifyMidtransSignature,
  getMidtransBasicAuth,
} from "../lib/midtrans";
import { MIDTRANS_RECON_GRACE_PERIOD_SECONDS } from "../lib/trip-service";

interface MockPayment {
  id: string;
  bookingId: string;
  purpose: "DOWN_PAYMENT" | "SETTLEMENT" | "FULL_PAYMENT";
  amount: number;
  paymentMethod: string;
  status: "PENDING" | "SUCCESS" | "EXPIRED" | "FAILED" | "CANCELLED";
  midtransOrderId: string;
  midtransTransactionId?: string | null;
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

class MockReviewDB {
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
    if (existing.status === "SUCCESS") {
      // Meniru klausa SQL database: WHERE id = ... AND status != 'SUCCESS'
      return;
    }
    this.payments.set(id, { ...existing, ...data });
  }
}

const db = new MockReviewDB();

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
  rawResponse?: any;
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
 * Logika cancelMidtransTransaction() dengan HTTP 412 yang mengecek Status API (Tahap 2.3.5)
 */
async function runCancelWith412Audit(orderId: string, directCancelOutcome: {
  resStatus: number;
  statusCode?: string;
  statusMessage?: string;
  body?: any;
}) {
  const statusCode = String(directCancelOutcome.statusCode || directCancelOutcome.resStatus);
  const statusMessage = String(directCancelOutcome.statusMessage || "");
  const body = directCancelOutcome.body || {};

  // 1. Sukses membatalkan secara normal (HTTP 200/201)
  if (directCancelOutcome.resStatus === 200 || statusCode === "200") {
    if (body.order_id && String(body.order_id).trim() !== String(orderId).trim()) {
      throw new Error("order_id mismatch");
    }
    return {
      success: true,
      statusCode: "200",
      statusMessage: "Transaction is cancelled.",
      gatewayStatus: "cancel",
      isAlreadyCancelled: false,
      isAlreadyPaid: false,
      isAlreadyExpired: false,
    };
  }

  // 2. HTTP 412: Jangan mengandalkan string pesan! Cek ground truth Status API
  if (directCancelOutcome.resStatus === 412 || statusCode === "412") {
    const statusRes = await mockStatusApi(orderId);
    if (statusRes.isFound && statusRes.data) {
      const actualStatus = (
        statusRes.transactionStatus ||
        statusRes.data.transaction_status ||
        ""
      ).toLowerCase();

      if (actualStatus === "settlement" || actualStatus === "capture") {
        return {
          success: false,
          statusCode: "412",
          statusMessage: `Transaksi sudah ${actualStatus} di gateway`,
          gatewayStatus: actualStatus,
          isAlreadyCancelled: false,
          isAlreadyPaid: true,
          isAlreadyExpired: false,
        };
      }

      if (actualStatus === "cancel") {
        return {
          success: true,
          statusCode: "412",
          statusMessage: "Transaksi sudah dibatalkan sebelumnya di gateway",
          gatewayStatus: "cancel",
          isAlreadyCancelled: true,
          isAlreadyPaid: false,
          isAlreadyExpired: false,
        };
      }

      if (actualStatus === "expire") {
        return {
          success: true,
          statusCode: "412",
          statusMessage: "Transaksi sudah kedaluwarsa di gateway",
          gatewayStatus: "expire",
          isAlreadyCancelled: false,
          isAlreadyPaid: false,
          isAlreadyExpired: true,
        };
      }

      if (actualStatus === "pending") {
        return {
          success: false,
          statusCode: "412",
          statusMessage: "Pembatalan ditolak: transaksi masih berstatus pending di gateway",
          gatewayStatus: "pending",
          isAlreadyCancelled: false,
          isAlreadyPaid: false,
          isAlreadyExpired: false,
        };
      }
    }

    if (!statusRes.isFound && statusRes.statusCode === "404") {
      return {
        success: false,
        statusCode: "404",
        statusMessage: "Cancel mengembalikan 412 tetapi transaksi tidak ditemukan di Status API",
        gatewayStatus: "not_found",
        isAlreadyCancelled: false,
        isAlreadyPaid: false,
        isAlreadyExpired: false,
      };
    }

    throw new Error(
      `Cancel 412 diterima tetapi Status API gagal diakses (${statusRes.error || "Unreachable"}). Status transaksi tetap UNCERTAIN.`
    );
  }

  // 3. HTTP 404
  if (directCancelOutcome.resStatus === 404 || statusCode === "404") {
    return {
      success: false,
      statusCode: "404",
      statusMessage: "Transaction doesn't exist.",
      gatewayStatus: "not_found",
      isAlreadyCancelled: false,
      isAlreadyPaid: false,
      isAlreadyExpired: false,
    };
  }

  throw new Error(`Midtrans cancel ditolak (${statusCode})`);
}

/**
 * Logika rekonsiliasi yang diselaraskan dengan representasi sen aman dan penanganan 412
 */
async function runFinalReconcile(orderId: string) {
  const payment = db.findPaymentByOrder(orderId);
  if (!payment) {
    return { reconciled: false, status: "FAILED", canRetry: true };
  }

  if (payment.status === "SUCCESS") {
    return { reconciled: true, status: "SUCCESS", payment, alreadyProcessed: true };
  }

  let statusCheck: any;
  try {
    statusCheck = await mockStatusApi(orderId);
  } catch (e) {
    statusCheck = {
      isFound: false,
      isUncertain: true,
      error: e instanceof Error ? e.message : String(e),
    };
  }

  // 1. Gateway Error 5xx
  if (statusCheck.isUncertain) {
    return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
  }

  // 2. Gateway 404
  if (!statusCheck.isFound && statusCheck.statusCode === "404") {
    const ageInSeconds = (Date.now() - new Date(payment.createdAt).getTime()) / 1000;
    if (ageInSeconds < 60) {
      return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
    }

    try {
      const cancelRes = await mockCancelApi(orderId);

      // Skenario A: 412 yang settled/capture
      if (cancelRes.isAlreadyPaid || cancelRes.gatewayStatus === "settlement" || cancelRes.gatewayStatus === "capture") {
        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          message: "Transaksi terdeteksi telah dibayar di gateway",
        };
      }

      // Skenario B: Status masih pending di gateway
      if (cancelRes.gatewayStatus === "pending") {
        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          message: "Transaksi masih aktif di gateway dan belum berhasil dibatalkan",
        };
      }

      // Skenario C: Cancel berhasil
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
        };
      }

      // Skenario D: Cancel 404
      if (cancelRes.statusCode === "404" || cancelRes.gatewayStatus === "not_found") {
        const doubleCheck = await mockStatusApi(orderId);
        if (doubleCheck.statusCode === "404") {
          db.updatePayment(payment.id, { status: "FAILED" });
          return {
            reconciled: true,
            status: "FAILED",
            payment: db.findPaymentByOrder(orderId),
            canRetry: true,
          };
        }
        return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
      }

      return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
    } catch (cancelErr) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        message: cancelErr instanceof Error ? cancelErr.message : "Cancel error",
      };
    }
  }

  // 3. Status Found di gateway
  const data = statusCheck.data;
  if (!data) {
    return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false };
  }

  const txStatus = (statusCheck.transactionStatus || data.transaction_status || "").toLowerCase();

  // Validasi nominal dengan representasi integer sen aman
  const rawGross = data.gross_amount;
  if (rawGross === undefined || rawGross === null || (typeof rawGross === "string" && rawGross.trim() === "")) {
    return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false, message: "Nominal kosong" };
  }

  const receivedAmount = Number(rawGross);
  const expectedAmount = Number(payment.amount);

  if (
    !Number.isFinite(receivedAmount) ||
    isNaN(receivedAmount) ||
    !Number.isFinite(expectedAmount) ||
    isNaN(expectedAmount)
  ) {
    return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false, message: "Nominal bukan angka valid" };
  }

  const centsReceived = Math.round(receivedAmount * 100);
  const centsExpected = Math.round(expectedAmount * 100);
  const amountDiff = Math.abs(receivedAmount - expectedAmount);

  if (centsReceived !== centsExpected || amountDiff >= 0.001) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      message: `Nominal mismatch: gateway=${receivedAmount}, lokal=${expectedAmount}`,
    };
  }

  // Validasi signature
  const isValidSig = verifyMidtransSignature({
    order_id: data.order_id,
    status_code: data.status_code || "200",
    gross_amount: String(data.gross_amount),
    signature_key: data.signature_key || "",
  });

  if (!isValidSig) {
    return { reconciled: false, status: "UNCERTAIN", payment, canRetry: false, message: "Signature tidak valid" };
  }

  if (txStatus === "settlement" || txStatus === "capture") {
    db.updatePayment(payment.id, { status: "SUCCESS" });
    return {
      reconciled: true,
      status: "SUCCESS",
      payment: db.findPaymentByOrder(orderId),
      canRetry: false,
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
  console.log("🧪 MENJALANKAN 12 PENGUJIAN TAHAP 2.3.5 — FINAL SECURITY REVIEW");
  console.log("==================================================================");

  const keyCurrent = "SB-Mid-sig-KEY-NEW-2026";
  const keyOld = "SB-Mid-sig-KEY-OLD-2025";
  const dummyServerKey = "SB-Mid-server-KEY-TEST";

  process.env.MIDTRANS_SERVER_KEY = dummyServerKey;
  process.env.MIDTRANS_SIGNATURE_SECRET_KEY = keyCurrent;
  process.env.MIDTRANS_SIGNATURE_SECRET_KEY_OLD = keyOld;

  const orderId = "TRIP-20261123-ORDER-999";
  const statusCode = "200";
  const grossAmount = "1000000.00";

  // 1. Signature menggunakan key terbaru
  {
    const raw = `${orderId}${statusCode}${grossAmount}${keyCurrent}`;
    const sigCurrent = crypto.createHash("sha512").update(raw).digest("hex");
    const isValid = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: sigCurrent,
    });
    assert(isValid === true, "Skenario 01: Signature menggunakan key terbaru valid");
  }

  // 2. Signature menggunakan key lama
  {
    const raw = `${orderId}${statusCode}${grossAmount}${keyOld}`;
    const sigOld = crypto.createHash("sha512").update(raw).digest("hex");
    const isValid = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: sigOld,
    });
    assert(isValid === true, "Skenario 02: Signature menggunakan key lama selama masa transisi valid");
  }

  // 3. Signature dengan kedua key salah
  {
    const raw = `${orderId}${statusCode}${grossAmount}wrong-key-value`;
    const sigBogus = crypto.createHash("sha512").update(raw).digest("hex");
    const isValid = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: sigBogus,
    });
    assert(isValid === false, "Skenario 03: Signature dengan kedua key salah ditolak");
  }

  // 4. Konfigurasi hanya satu key (tanpa key lama)
  {
    delete process.env.MIDTRANS_SIGNATURE_SECRET_KEY_OLD;
    const rawCurrent = `${orderId}${statusCode}${grossAmount}${keyCurrent}`;
    const sigCurrent = crypto.createHash("sha512").update(rawCurrent).digest("hex");

    const rawOld = `${orderId}${statusCode}${grossAmount}${keyOld}`;
    const sigOld = crypto.createHash("sha512").update(rawOld).digest("hex");

    const isValidCurrent = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: sigCurrent,
    });
    const isValidOld = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: sigOld,
    });

    assert(
      isValidCurrent === true && isValidOld === false,
      "Skenario 04: Konfigurasi satu key bekerja: key terbaru lolos, key lama ditolak"
    );
    // Kembalikan env
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY_OLD = keyOld;
  }

  // 5. Tidak ada key yang dikonfigurasi
  {
    delete process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
    delete process.env.MIDTRANS_SIGNATURE_SECRET_KEY_OLD;
    const rawCurrent = `${orderId}${statusCode}${grossAmount}${keyCurrent}`;
    const sigCurrent = crypto.createHash("sha512").update(rawCurrent).digest("hex");

    const isValid = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: sigCurrent,
    });
    assert(
      isValid === false,
      "Skenario 05: Tidak ada key dikonfigurasi -> ditolak, tidak pernah bypass"
    );
    // Kembalikan env
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY = keyCurrent;
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY_OLD = keyOld;
  }

  // Setup dasar DB untuk pengujian rekonsiliasi dan cancel
  const setupTestPayment = (overrides?: Partial<MockPayment>) => {
    db.reset();
    const p: MockPayment = {
      id: "pay-final-001",
      bookingId: "book-final-001",
      purpose: "DOWN_PAYMENT",
      amount: 1000000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: orderId,
      createdAt: new Date(Date.now() - 75000), // > 60 detik
      ...overrides,
    };
    db.createPayment(p);
    return p;
  };

  // 6. HTTP 412 dengan Status API settlement
  {
    const p = setupTestPayment();
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: { order_id: p.midtransOrderId, transaction_status: "settlement" },
    });

    const cancelRes = await runCancelWith412Audit(p.midtransOrderId, {
      resStatus: 412,
      statusMessage: "Generic 412 error",
    });

    // Panggilan awal reconcile adalah 404 (sehingga mencoba cancel), lalu cancel menghasilkan cancelRes
    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    mockCancelApi = async () => cancelRes;
    const recon = await runFinalReconcile(p.midtransOrderId);

    assert(
      cancelRes.isAlreadyPaid === true &&
        cancelRes.success === false &&
        recon.status === "UNCERTAIN" &&
        recon.canRetry === false &&
        db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 06: HTTP 412 dengan Status API settlement -> isAlreadyPaid=true, status lokal tidak di-FAILED-kan"
    );
  }

  // 7. HTTP 412 dengan Status API pending
  {
    const p = setupTestPayment();
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "pending",
      data: { order_id: p.midtransOrderId, transaction_status: "pending" },
    });

    const cancelRes = await runCancelWith412Audit(p.midtransOrderId, {
      resStatus: 412,
      statusMessage: "Transaction cannot be cancelled",
    });

    // Panggilan awal reconcile adalah 404
    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    mockCancelApi = async () => cancelRes;
    const recon = await runFinalReconcile(p.midtransOrderId);

    assert(
      cancelRes.gatewayStatus === "pending" &&
        cancelRes.success === false &&
        recon.status === "UNCERTAIN" &&
        recon.canRetry === false &&
        db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 07: HTTP 412 dengan Status API pending -> transaksi belum terbukti batal, status tetap UNCERTAIN"
    );
  }

  // 8. HTTP 412 dengan Status API cancel
  {
    const p = setupTestPayment();
    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "cancel",
      data: { order_id: p.midtransOrderId, transaction_status: "cancel" },
    });

    const cancelRes = await runCancelWith412Audit(p.midtransOrderId, {
      resStatus: 412,
      statusMessage: "Already cancelled",
    });

    // Panggilan awal reconcile adalah 404
    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    mockCancelApi = async () => cancelRes;
    const recon = await runFinalReconcile(p.midtransOrderId);

    assert(
      cancelRes.gatewayStatus === "cancel" &&
        cancelRes.success === true &&
        recon.status === "FAILED" &&
        recon.canRetry === true &&
        db.findPaymentByOrder(p.midtransOrderId)?.status === "FAILED",
      "Skenario 08: HTTP 412 dengan Status API cancel -> terverifikasi cancel di gateway, lokal FAILED, canRetry=true"
    );
  }

  // 9. HTTP 412 dengan Status API gagal atau tidak dapat diakses
  {
    const p = setupTestPayment();
    mockStatusApi = async () => {
      throw new Error("ETIMEDOUT: Status API down");
    };

    let thrownError = false;
    try {
      await runCancelWith412Audit(p.midtransOrderId, {
        resStatus: 412,
        statusMessage: "Error 412",
      });
    } catch {
      thrownError = true;
    }

    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    mockCancelApi = async () => {
      throw new Error("ETIMEDOUT: Status API down saat menangani 412");
    };
    const recon = await runFinalReconcile(p.midtransOrderId);

    assert(
      thrownError === true &&
        recon.status === "UNCERTAIN" &&
        recon.canRetry === false &&
        db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 09: HTTP 412 dengan Status API gagal diakses -> pertahankan UNCERTAIN, canRetry=false"
    );
  }

  // 10. Nominal dengan format desimal yang berbeda tetapi nilai uang sama
  {
    const p = setupTestPayment({ amount: 1000000 });
    const raw = `${p.midtransOrderId}2001000000.00${keyCurrent}`;
    const sig = crypto.createHash("sha512").update(raw).digest("hex");

    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.00", // Format string desimal .00
        currency: "IDR",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });

    const recon = await runFinalReconcile(p.midtransOrderId);
    assert(
      recon.status === "SUCCESS" && db.findPaymentByOrder(p.midtransOrderId)?.status === "SUCCESS",
      "Skenario 10: Nominal '1000000.00' vs 1000000 -> nilai uang sama terkonfirmasi SUCCESS"
    );
  }

  // 11. Nominal yang benar-benar berbeda
  {
    const p = setupTestPayment({ amount: 1000000 });
    const raw = `${p.midtransOrderId}2001000000.40${keyCurrent}`;
    const sig = crypto.createHash("sha512").update(raw).digest("hex");

    mockStatusApi = async () => ({
      isFound: true,
      isUncertain: false,
      statusCode: "200",
      transactionStatus: "settlement",
      data: {
        order_id: p.midtransOrderId,
        status_code: "200",
        gross_amount: "1000000.40", // Selisih 40 sen
        currency: "IDR",
        signature_key: sig,
        transaction_status: "settlement",
      },
    });

    const recon = await runFinalReconcile(p.midtransOrderId);
    assert(
      recon.status === "UNCERTAIN" &&
        recon.canRetry === false &&
        Boolean(recon.message?.includes("Nominal mismatch")) &&
        db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 11: Nominal berbeda ('1000000.40' vs 1000000) ditolak tegas sebagai UNCERTAIN"
    );
  }

  // 12. Status SUCCESS tidak dapat diturunkan
  {
    const p = setupTestPayment({ status: "SUCCESS" });

    // Coba downgrade langsung di DB
    db.updatePayment(p.id, { status: "FAILED" });
    const afterDirectUpdate = db.findPaymentByOrder(p.midtransOrderId)!;

    // Rekonsiliasi pada transaksi SUCCESS
    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    mockCancelApi = async () => ({
      success: true,
      statusCode: "200",
      statusMessage: "Transaction is cancelled.",
      gatewayStatus: "cancel",
      isAlreadyCancelled: false,
      isAlreadyPaid: false,
      isAlreadyExpired: false,
    });

    const recon = await runFinalReconcile(p.midtransOrderId);

    assert(
      afterDirectUpdate.status === "SUCCESS" &&
        recon.status === "SUCCESS" &&
        recon.reconciled === true &&
        db.findPaymentByOrder(p.midtransOrderId)?.status === "SUCCESS",
      "Skenario 12: Status SUCCESS tidak pernah dapat diturunkan menjadi FAILED/CANCELLED"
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
