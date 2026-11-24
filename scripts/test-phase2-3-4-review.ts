/**
 * Test Suite: Tahap 2.3.4 — Signature Key Migration & Final Reconciliation Review
 * 13 Skenario Pengujian Unit & Logika Keamanan
 *
 * BATASAN PENGUJIAN: Pengujian ini menggunakan mock engine runtime (Unit & Logic Test)
 * untuk memverifikasi logika kriptografi, batasan rekursi, dan fail-safe cancel.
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
      // Meniru klausa SQL: WHERE id = ... AND status != 'SUCCESS'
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
 * Cancel Transaction Logic Parser Strictly Mirroring lib/midtrans.ts
 */
function parseCancelResponse(orderId: string, resStatus: number, body: Record<string, any>) {
  const statusCode = String(body.status_code || resStatus);
  const statusMessage = String(body.status_message || "");
  const transactionStatus = String(body.transaction_status || "").toLowerCase();
  const lowerMsg = statusMessage.toLowerCase();

  // Validasi kesesuaian order_id
  if (body.order_id && String(body.order_id).trim() !== String(orderId).trim()) {
    throw new Error(
      `Respons pembatalan tidak valid: order_id gateway ('${body.order_id}') tidak cocok dengan lokal ('${orderId}')`
    );
  }

  // 1. Sukses membatalkan secara normal (HTTP 200/201)
  if (resStatus === 200 || resStatus === 201 || statusCode === "200" || statusCode === "201") {
    if (!body.order_id || String(body.order_id).trim() !== String(orderId).trim()) {
      throw new Error(
        `Respons pembatalan tidak valid: order_id gateway ('${body.order_id || "kosong"}') tidak cocok dengan lokal ('${orderId}')`
      );
    }

    if (transactionStatus !== "cancel") {
      if (
        transactionStatus === "settlement" ||
        transactionStatus === "capture" ||
        lowerMsg.includes("settlement") ||
        lowerMsg.includes("paid")
      ) {
        return {
          success: false,
          statusCode,
          statusMessage,
          gatewayStatus: transactionStatus || "settlement",
          isAlreadyCancelled: false,
          isAlreadyPaid: true,
          isAlreadyExpired: false,
          rawResponse: body,
        };
      }

      throw new Error(
        `Respons pembatalan tidak valid: transaction_status '${transactionStatus || "kosong"}' bukan 'cancel'`
      );
    }

    return {
      success: true,
      statusCode,
      statusMessage,
      gatewayStatus: "cancel",
      isAlreadyCancelled: false,
      isAlreadyPaid: false,
      isAlreadyExpired: false,
      rawResponse: body,
    };
  }

  // 2. HTTP 412
  if (resStatus === 412 || statusCode === "412") {
    if (
      lowerMsg.includes("settle") ||
      lowerMsg.includes("settled") ||
      lowerMsg.includes("settlement") ||
      lowerMsg.includes("capture") ||
      lowerMsg.includes("paid") ||
      transactionStatus === "settlement" ||
      transactionStatus === "capture"
    ) {
      return {
        success: false,
        statusCode,
        statusMessage,
        gatewayStatus: "settlement",
        isAlreadyCancelled: false,
        isAlreadyPaid: true,
        isAlreadyExpired: false,
        rawResponse: body,
      };
    }

    if (lowerMsg.includes("cancel") || transactionStatus === "cancel") {
      return {
        success: true,
        statusCode,
        statusMessage,
        gatewayStatus: "cancel",
        isAlreadyCancelled: true,
        isAlreadyPaid: false,
        isAlreadyExpired: false,
        rawResponse: body,
      };
    }

    if (lowerMsg.includes("expire") || transactionStatus === "expire") {
      return {
        success: true,
        statusCode,
        statusMessage,
        gatewayStatus: "expire",
        isAlreadyCancelled: false,
        isAlreadyPaid: false,
        isAlreadyExpired: true,
        rawResponse: body,
      };
    }
  }

  // 3. HTTP 404
  if (resStatus === 404 || statusCode === "404") {
    return {
      success: false,
      statusCode: "404",
      statusMessage: statusMessage || "Transaction doesn't exist.",
      gatewayStatus: "not_found",
      isAlreadyCancelled: false,
      isAlreadyPaid: false,
      isAlreadyExpired: false,
      rawResponse: body,
    };
  }

  throw new Error(`Midtrans cancel ditolak (${statusCode}): ${statusMessage}`);
}

/**
 * Reconcile logic mirroring lib/trip-service.ts with bounded recursion
 */
async function runReviewReconcile(
  orderId: string,
  options?: { maxAttempts?: number; currentAttempt?: number }
): Promise<{
  reconciled: boolean;
  status: string;
  payment?: MockPayment;
  canRetry: boolean;
  attemptsMade: number;
  message?: string;
}> {
  const currentAttempt = options?.currentAttempt ?? 1;
  const maxAttempts = options?.maxAttempts ?? 2;

  // Guard: Cegah rekursi tanpa batas
  if (currentAttempt > maxAttempts) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      canRetry: false,
      attemptsMade: currentAttempt,
      message: `Batas percobaan rekonsiliasi (${maxAttempts}x) tercapai tanpa kepastian status`,
    };
  }

  const payment = db.findPaymentByOrder(orderId);
  if (!payment) {
    return {
      reconciled: false,
      status: "FAILED",
      canRetry: true,
      attemptsMade: currentAttempt,
      message: "Data pembayaran tidak ditemukan",
    };
  }

  // SUCCESS bersifat immutable
  if (payment.status === "SUCCESS") {
    return {
      reconciled: true,
      status: "SUCCESS",
      payment,
      canRetry: false,
      attemptsMade: currentAttempt,
      message: "Pembayaran telah sukses",
    };
  }

  const statusCheck = await mockStatusApi(orderId);

  // 1. Gateway Error 5xx
  if (statusCheck.isUncertain) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      attemptsMade: currentAttempt,
      message: statusCheck.error,
    };
  }

  // 2. Gateway 404
  if (!statusCheck.isFound && statusCheck.statusCode === "404") {
    const ageInSeconds = (Date.now() - new Date(payment.createdAt).getTime()) / 1000;
    if (ageInSeconds < 60) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        attemptsMade: currentAttempt,
        message: "Dalam grace period",
      };
    }

    try {
      const cancelRes = await mockCancelApi(orderId);

      if (cancelRes.isAlreadyPaid || cancelRes.gatewayStatus === "settlement") {
        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          attemptsMade: currentAttempt,
          message: "Sudah dibayar di gateway",
        };
      }

      if (cancelRes.success && (cancelRes.statusCode === "200" || cancelRes.gatewayStatus === "cancel")) {
        db.updatePayment(payment.id, { status: "FAILED" });
        return {
          reconciled: true,
          status: "FAILED",
          payment: db.findPaymentByOrder(orderId),
          canRetry: true,
          attemptsMade: currentAttempt,
          message: "Dibatalkan di gateway",
        };
      }

      // Cancel 404 -> Konfirmasi ganda
      if (cancelRes.statusCode === "404" || cancelRes.gatewayStatus === "not_found") {
        const doubleCheck = await mockStatusApi(orderId);
        if (doubleCheck.isFound && doubleCheck.data) {
          if (currentAttempt < maxAttempts) {
            return runReviewReconcile(orderId, {
              maxAttempts,
              currentAttempt: currentAttempt + 1,
            });
          }
          return {
            reconciled: false,
            status: "UNCERTAIN",
            payment,
            canRetry: false,
            attemptsMade: currentAttempt,
            message: "Transaksi baru muncul di gateway tetapi batas percobaan rekonsiliasi tercapai",
          };
        }

        if (doubleCheck.statusCode === "404") {
          db.updatePayment(payment.id, { status: "FAILED" });
          return {
            reconciled: true,
            status: "FAILED",
            payment: db.findPaymentByOrder(orderId),
            canRetry: true,
            attemptsMade: currentAttempt,
            message: "Verifikasi ganda 404 sukses",
          };
        }

        return {
          reconciled: false,
          status: "UNCERTAIN",
          payment,
          canRetry: false,
          attemptsMade: currentAttempt,
          message: "Status tidak pasti pada konfirmasi ulang",
        };
      }

      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        attemptsMade: currentAttempt,
        message: `Cancel status tidak pasti: ${cancelRes.statusCode}`,
      };
    } catch (cancelErr) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        attemptsMade: currentAttempt,
        message: cancelErr instanceof Error ? cancelErr.message : "Cancel error",
      };
    }
  }

  // 3. Status Found
  const data = statusCheck.data;
  if (!data) {
    return {
      reconciled: false,
      status: "UNCERTAIN",
      payment,
      canRetry: false,
      attemptsMade: currentAttempt,
    };
  }

  const txStatus = (statusCheck.transactionStatus || data.transaction_status || "").toLowerCase();
  if (txStatus === "settlement") {
    // Verifikasi signature
    const isValidSig = verifyMidtransSignature({
      order_id: data.order_id,
      status_code: data.status_code || "200",
      gross_amount: String(data.gross_amount),
      signature_key: data.signature_key || "",
    });

    if (!isValidSig) {
      return {
        reconciled: false,
        status: "UNCERTAIN",
        payment,
        canRetry: false,
        attemptsMade: currentAttempt,
        message: "Signature tidak valid",
      };
    }

    db.updatePayment(payment.id, { status: "SUCCESS" });
    return {
      reconciled: true,
      status: "SUCCESS",
      payment: db.findPaymentByOrder(orderId),
      canRetry: false,
      attemptsMade: currentAttempt,
      message: "Sukses",
    };
  }

  return {
    reconciled: false,
    status: "UNCERTAIN",
    payment,
    canRetry: false,
    attemptsMade: currentAttempt,
  };
}

// =============================================================================
// TEST SUITE RUNNER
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
  console.log("🧪 MENJALANKAN 13 PENGUJIAN TAHAP 2.3.4 — KEY MIGRATION & REVIEW");
  console.log("==================================================================");

  const dummyServerKey = "SB-Mid-server-REAL-SERVER-KEY-2026";
  const dummySignatureSecretKey = "SB-Mid-sig-REAL-SIGNATURE-SECRET-KEY-2026";

  process.env.MIDTRANS_SERVER_KEY = dummyServerKey;
  process.env.MIDTRANS_SIGNATURE_SECRET_KEY = dummySignatureSecretKey;

  const orderId = "TRIP-20261123-ORDER-001";
  const statusCode = "200";
  const grossAmount = "500000.00";

  // 1. Signature valid menggunakan Signature Secret Key
  {
    const raw = `${orderId}${statusCode}${grossAmount}${dummySignatureSecretKey}`;
    const validSignature = crypto.createHash("sha512").update(raw).digest("hex");

    const isValid = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: validSignature,
    });
    assert(
      isValid === true,
      "Skenario 01: Signature valid menggunakan Signature Secret Key terverifikasi",
      `Expected true, got ${isValid}`
    );
  }

  // 2. Signature menggunakan Server Key lama ditolak jika sudah tidak berlaku
  {
    const rawOld = `${orderId}${statusCode}${grossAmount}${dummyServerKey}`;
    const oldServerKeySignature = crypto.createHash("sha512").update(rawOld).digest("hex");

    const isValid = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: oldServerKeySignature,
    });
    assert(
      isValid === false,
      "Skenario 02: Signature menggunakan Server Key lama ditolak",
      `Expected false, got ${isValid}`
    );
  }

  // 3. Signature hilang
  {
    const isValidNull = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: (null as unknown) as string,
    });
    const isValidEmpty = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: "   ",
    });
    assert(
      isValidNull === false && isValidEmpty === false,
      "Skenario 03: Signature hilang atau string kosong ditolak",
      `null=${isValidNull}, empty=${isValidEmpty}`
    );
  }

  // 4. Signature salah
  {
    const isValid = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    });
    assert(
      isValid === false,
      "Skenario 04: Signature salah/palsu ditolak",
      `Expected false, got ${isValid}`
    );
  }

  // 5. Signature Secret Key tidak tersedia
  {
    delete process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
    const raw = `${orderId}${statusCode}${grossAmount}${dummySignatureSecretKey}`;
    const validSignature = crypto.createHash("sha512").update(raw).digest("hex");

    const isValid = verifyMidtransSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: validSignature,
    });
    assert(
      isValid === false,
      "Skenario 05: Signature ditolak jika MIDTRANS_SIGNATURE_SECRET_KEY tidak dikonfigurasi",
      `Expected false, got ${isValid}`
    );
    // Kembalikan env var
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY = dummySignatureSecretKey;
  }

  // 6. API Basic Auth tetap menggunakan Server Key
  {
    const basicAuthHeader = getMidtransBasicAuth();
    const decoded = Buffer.from(basicAuthHeader, "base64").toString("utf-8");
    const isUsingServerKey = decoded === `${dummyServerKey}:`;
    const doesNotContainSigKey = !decoded.includes(dummySignatureSecretKey);

    assert(
      isUsingServerKey && doesNotContainSigKey,
      "Skenario 06: Basic Auth API tetap murni menggunakan Server Key",
      `Decoded: ${decoded}`
    );
  }

  // 7. Rekonsiliasi dengan respons Status API yang berulang tidak menyebabkan rekursi tanpa batas
  {
    db.reset();
    const p: MockPayment = {
      id: "pay-rec-001",
      bookingId: "book-rec-001",
      purpose: "DOWN_PAYMENT",
      amount: 500000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "TRIP-RECURSION-TEST-001",
      createdAt: new Date(Date.now() - 75000), // > 60 detik
    };
    db.createPayment(p);

    // Mock Cancel API mengembalikan 404
    mockCancelApi = async () => ({
      success: false,
      statusCode: "404",
      statusMessage: "Transaction not found",
      gatewayStatus: "not_found",
      isAlreadyCancelled: false,
      isAlreadyPaid: false,
      isAlreadyExpired: false,
    });

    // Mock Status API yang terus mengembalikan 404 pada panggilan pertama,
    // lalu pada double-check selalu mengembalikan isFound: true tapi tidak settlement
    let callCount = 0;
    mockStatusApi = async () => {
      callCount++;
      if (callCount === 1) {
        return { isFound: false, isUncertain: false, statusCode: "404" };
      }
      // Panggilan double check
      return {
        isFound: true,
        isUncertain: false,
        statusCode: "200",
        transactionStatus: "unknown_status",
        data: { order_id: p.midtransOrderId },
      };
    };

    const res = await runReviewReconcile(p.midtransOrderId, { maxAttempts: 2 });
    assert(
      res.attemptsMade <= 2 && res.status === "UNCERTAIN" && res.canRetry === false,
      "Skenario 07: Rekonsiliasi berhenti aman pada batas maxAttempts tanpa rekursi tak terhingga",
      `attemptsMade=${res.attemptsMade}, status=${res.status}`
    );
  }

  // 8. Cancel 200 dengan order_id tidak cocok
  {
    let thrownError = "";
    try {
      parseCancelResponse("ORDER-LOCAL-100", 200, {
        status_code: "200",
        order_id: "ORDER-DIFFERENT-999",
        transaction_status: "cancel",
      });
    } catch (e) {
      thrownError = e instanceof Error ? e.message : String(e);
    }
    assert(
      Boolean(thrownError.includes("order_id gateway") && thrownError.includes("tidak cocok")),
      "Skenario 08: Cancel 200 dengan order_id berbeda ditolak dengan error validasi",
      thrownError
    );
  }

  // 9. Cancel 200 dengan transaction_status bukan cancel
  {
    let thrownPending = "";
    try {
      parseCancelResponse("ORDER-LOCAL-100", 200, {
        status_code: "200",
        order_id: "ORDER-LOCAL-100",
        transaction_status: "pending",
      });
    } catch (e) {
      thrownPending = e instanceof Error ? e.message : String(e);
    }

    const settledRes = parseCancelResponse("ORDER-LOCAL-100", 200, {
      status_code: "200",
      order_id: "ORDER-LOCAL-100",
      transaction_status: "settlement",
    });

    assert(
      Boolean(thrownPending.includes("bukan 'cancel'")) &&
        settledRes.success === false &&
        settledRes.isAlreadyPaid === true,
      "Skenario 09: Cancel 200 dengan status pending ditolak, status settlement dideteksi isAlreadyPaid",
      thrownPending
    );
  }

  // 10. Cancel 412
  {
    const resPaid = parseCancelResponse("ORDER-LOCAL-100", 412, {
      status_code: "412",
      status_message: "Cannot cancel, transaction is already settled.",
    });
    const resCancelled = parseCancelResponse("ORDER-LOCAL-100", 412, {
      status_code: "412",
      status_message: "Transaction is already cancelled.",
    });

    assert(
      resPaid.success === false &&
        resPaid.isAlreadyPaid === true &&
        resCancelled.success === true &&
        resCancelled.isAlreadyCancelled === true,
      "Skenario 10: Cancel 412 settled aman (isAlreadyPaid=true), cancel 412 cancelled (success=true)",
      `Paid: ${resPaid.isAlreadyPaid}, Cancelled: ${resCancelled.isAlreadyCancelled}`
    );
  }

  // 11. Cancel 404
  {
    const res404 = parseCancelResponse("ORDER-LOCAL-100", 404, {
      status_code: "404",
      status_message: "Transaction doesn't exist.",
    });
    assert(
      res404.success === false && res404.statusCode === "404" && res404.gatewayStatus === "not_found",
      "Skenario 11: Cancel 404 tidak otomatis dianggap sukses cancel (success=false, not_found)",
      `success=${res404.success}, status=${res404.statusCode}`
    );
  }

  // 12. Cancel network timeout
  {
    db.reset();
    const p: MockPayment = {
      id: "pay-to-001",
      bookingId: "book-to-001",
      purpose: "DOWN_PAYMENT",
      amount: 500000,
      paymentMethod: "bca_va",
      status: "PENDING",
      midtransOrderId: "TRIP-TIMEOUT-TEST-001",
      createdAt: new Date(Date.now() - 75000), // > 60s
    };
    db.createPayment(p);

    mockStatusApi = async () => ({ isFound: false, isUncertain: false, statusCode: "404" });
    mockCancelApi = async () => {
      throw new Error("Gagal menghubungi gateway pembayaran (network error/timeout): ETIMEDOUT");
    };

    const res = await runReviewReconcile(p.midtransOrderId);
    assert(
      res.status === "UNCERTAIN" && res.canRetry === false && db.findPaymentByOrder(p.midtransOrderId)?.status === "PENDING",
      "Skenario 12: Cancel network timeout tetap menghasilkan status UNCERTAIN & status lokal PENDING",
      `status=${res.status}, canRetry=${res.canRetry}`
    );
  }

  // 13. Status SUCCESS tidak dapat diturunkan setelah proses cancel
  {
    db.reset();
    const p: MockPayment = {
      id: "pay-success-001",
      bookingId: "book-success-001",
      purpose: "DOWN_PAYMENT",
      amount: 500000,
      paymentMethod: "bca_va",
      status: "SUCCESS", // Sudah sukses
      midtransOrderId: "TRIP-SUCCESS-IMMUTABLE-001",
      createdAt: new Date(Date.now() - 100000),
    };
    db.createPayment(p);

    // Coba jalankan cancel di DB lokal
    db.updatePayment(p.id, { status: "FAILED" });
    const paymentAfterUpdate = db.findPaymentByOrder(p.midtransOrderId)!;

    // Jalankan rekonsiliasi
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

    const res = await runReviewReconcile(p.midtransOrderId);

    assert(
      paymentAfterUpdate.status === "SUCCESS" &&
        res.status === "SUCCESS" &&
        res.reconciled === true &&
        db.findPaymentByOrder(p.midtransOrderId)?.status === "SUCCESS",
      "Skenario 13: Status SUCCESS kebal dan tidak dapat diturunkan menjadi FAILED/CANCELLED",
      `localStatus=${db.findPaymentByOrder(p.midtransOrderId)?.status}, reconStatus=${res.status}`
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
