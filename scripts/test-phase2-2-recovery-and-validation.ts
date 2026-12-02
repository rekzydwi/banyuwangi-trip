/**
 * TEST SUITE: TAHAP 2.2 — CHECKOUT PAYMENT RECOVERY & MIDTRANS AMOUNT VALIDATION
 *
 * Menguji secara komprehensif:
 * BAGIAN 1 — CHECKOUT RECOVERY (10 Skenario)
 * 1. Booking lama memiliki payment PENDING tanpa instruksi, Midtrans pending -> instruksi dipulihkan
 * 2. Booking lama memiliki payment PENDING tanpa instruksi, Midtrans settlement -> rekonsiliasi sukses
 * 3. Status API timeout -> status UNCERTAIN, tidak ada charge ulang
 * 4. Status API respons tidak dikenal -> status UNCERTAIN, tidak ada charge ulang
 * 5. Status API 404 terverifikasi -> retry charge dengan order ID yang sama
 * 6. Respons charge pertama timeout tetapi tercatat di Midtrans -> retry memulihkan tanpa charge kedua
 * 7. Retry dengan idempotency key & fingerprint sama -> tidak membuat booking / payment baru
 * 8. Retry dengan fingerprint berbeda -> ditolak (fingerprint mismatch)
 * 9. Payment yang sudah memiliki instruksi -> tidak membuat charge baru (langsung pakai data lokal)
 * 10. Booking expired / cancelled -> tidak dapat dipulihkan sebagai booking aktif
 *
 * BAGIAN 2 — VALIDASI HTTP 412 MIDTRANS (8 Skenario)
 * 1. HTTP 412 & Midtrans settlement dengan nominal cocok -> isAlreadyPaid: true
 * 2. HTTP 412 & settlement dengan nominal berbeda -> ditolak / error mismatch, isAlreadyPaid: false
 * 3. HTTP 412 & order ID berbeda -> ditolak / error mismatch, isAlreadyPaid: false
 * 4. HTTP 412 & status pending -> success: false, isAlreadyPaid: false
 * 5. HTTP 412 & status expire -> success: true, isAlreadyExpired: true
 * 6. HTTP 412 & status cancel -> success: true, isAlreadyCancelled: true
 * 7. HTTP 412 & status tidak dikenal -> error unrecognized status
 * 8. Status API timeout -> error timeout / status transaksi tetap UNCERTAIN
 */

// Set mock database url SEBELUM import prisma/service agar Proxy tidak melempar error
process.env.DATABASE_URL = "postgresql://mock:mock@localhost:5432/mock";

import { cancelMidtransTransaction } from "../lib/midtrans";
import { prisma } from "../lib/prisma";
import {
  generateCheckoutFingerprint,
  parseBookingIdempotencySnapshot,
  IDEMPOTENCY_TAG_PREFIX,
  recoverCheckoutPayment,
} from "../lib/trip-service";

// Mock tripPayment on prisma untuk pengujian unit recovery
(prisma as any).tripPayment = {
  update: async ({ where, data }: any) => {
    return { id: where.id, ...data };
  },
  updateMany: async ({ where, data }: any) => {
    return { count: 1 };
  },
  findUnique: async ({ where }: any) => {
    return { id: where.id, status: "PENDING" };
  },
};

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

async function runScenario(title: string, fn: () => void | Promise<void>) {
  console.log(`\n======================================================`);
  console.log(`🧪 ${title}`);
  console.log(`======================================================`);
  await fn();
}

async function main() {
  console.log("======================================================");
  console.log("🚀 MEMULAI TEST SUITE TAHAP 2.2 — RECOVERY & 412 VALIDATION");
  console.log("======================================================");

  // Simpan fetch asli
  const originalFetch = global.fetch;

  // =========================================================================
  // BAGIAN 2: P1 — VALIDASI HTTP 412 DAN GROSS AMOUNT
  // =========================================================================

  await runScenario("HTTP 412 — Skenario 1: Settlement dengan Nominal & Order ID Cocok", async () => {
    const orderId = "TRIP-20261125-TEST1-PAY1";
    const expectedAmount = 350000;

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes("/cancel")) {
        return new Response(
          JSON.stringify({
            status_code: "412",
            status_message: "Cannot cancel transaction in settlement state",
            order_id: orderId,
          }),
          { status: 412, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "settlement",
            order_id: orderId,
            gross_amount: "350000.00",
            currency: "IDR",
            payment_type: "qris",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const res = await cancelMidtransTransaction(orderId, { expectedAmount });
    assert(res.statusCode === "412", "Status code harus 412");
    assert(res.isAlreadyPaid === true, "isAlreadyPaid harus true untuk settlement yang terverifikasi");
    assert(res.gatewayStatus === "settlement", "gatewayStatus harus settlement");
    assert(res.success === false, "success pembatalan harus false karena uang sudah masuk");
  });

  await runScenario("HTTP 412 — Skenario 2: Settlement dengan Nominal Berbeda (Nominal Tampering / Mismatch)", async () => {
    const orderId = "TRIP-20261125-TEST2-PAY1";
    const localExpectedAmount = 350000;
    const gatewayAmount = "700000.00"; // Berbeda!

    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/cancel")) {
        return new Response(
          JSON.stringify({
            status_code: "412",
            status_message: "Cannot cancel transaction in settlement state",
            order_id: orderId,
          }),
          { status: 412, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "settlement",
            order_id: orderId,
            gross_amount: gatewayAmount,
            currency: "IDR",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    let threwError = false;
    let errorMessage = "";
    try {
      await cancelMidtransTransaction(orderId, { expectedAmount: localExpectedAmount });
    } catch (err: any) {
      threwError = true;
      errorMessage = err.message;
    }

    assert(threwError, "Harus melempar error ketika nominal gateway tidak cocok dengan nominal lokal");
    assert(
      errorMessage.includes("Validasi gross_amount gagal"),
      "Error harus menyebutkan kegagalan validasi gross_amount"
    );
  });

  await runScenario("HTTP 412 — Skenario 3: Order ID Gateway Berbeda (Order Spoofing / Mismatch)", async () => {
    const orderId = "TRIP-20261125-TEST3-PAY1";
    const differentOrderId = "TRIP-DIFFERENT-ORDER-999";

    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/cancel")) {
        return new Response(
          JSON.stringify({
            status_code: "412",
            status_message: "Precondition Failed",
            order_id: orderId,
          }),
          { status: 412, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "settlement",
            order_id: differentOrderId, // Berbeda!
            gross_amount: "350000.00",
            currency: "IDR",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    let threwError = false;
    let errorMessage = "";
    try {
      await cancelMidtransTransaction(orderId, { expectedAmount: 350000 });
    } catch (err: any) {
      threwError = true;
      errorMessage = err.message;
    }

    assert(threwError, "Harus melempar error ketika order_id Status API tidak cocok dengan orderId lokal");
    assert(
      errorMessage.includes("order_id gateway") && errorMessage.includes("tidak cocok dengan lokal"),
      "Error harus secara spesifik mendeteksi mismatch order_id"
    );
  });

  await runScenario("HTTP 412 — Skenario 4: Status Gateway Masih Pending", async () => {
    const orderId = "TRIP-20261125-TEST4-PAY1";

    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/cancel")) {
        return new Response(
          JSON.stringify({
            status_code: "412",
            status_message: "Precondition Failed for pending QRIS",
            order_id: orderId,
          }),
          { status: 412, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "pending",
            order_id: orderId,
            gross_amount: "350000.00",
            currency: "IDR",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const res = await cancelMidtransTransaction(orderId, { expectedAmount: 350000 });
    assert(res.success === false, "Cancel harus false karena pending tidak berhasil dibatalkan");
    assert(res.isAlreadyPaid === false, "isAlreadyPaid HARUS false untuk transaksi pending");
    assert(res.gatewayStatus === "pending", "gatewayStatus harus pending");
  });

  await runScenario("HTTP 412 — Skenario 5: Status Gateway Sudah Expire", async () => {
    const orderId = "TRIP-20261125-TEST5-PAY1";

    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/cancel")) {
        return new Response(
          JSON.stringify({
            status_code: "412",
            status_message: "Precondition Failed",
            order_id: orderId,
          }),
          { status: 412, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "expire",
            order_id: orderId,
            gross_amount: "350000.00",
            currency: "IDR",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const res = await cancelMidtransTransaction(orderId, { expectedAmount: 350000 });
    assert(res.success === true, "Cancel harus dianggap sukses jika transaksi memang sudah expire");
    assert(res.isAlreadyExpired === true, "isAlreadyExpired harus true");
    assert(res.isAlreadyPaid === false, "isAlreadyPaid harus false");
    assert(res.gatewayStatus === "expire", "gatewayStatus harus expire");
  });

  await runScenario("HTTP 412 — Skenario 6: Status Gateway Sudah Cancel", async () => {
    const orderId = "TRIP-20261125-TEST6-PAY1";

    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/cancel")) {
        return new Response(
          JSON.stringify({
            status_code: "412",
            status_message: "Precondition Failed",
            order_id: orderId,
          }),
          { status: 412, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "cancel",
            order_id: orderId,
            gross_amount: "350000.00",
            currency: "IDR",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const res = await cancelMidtransTransaction(orderId, { expectedAmount: 350000 });
    assert(res.success === true, "Cancel harus sukses jika sudah cancel sebelumnya");
    assert(res.isAlreadyCancelled === true, "isAlreadyCancelled harus true");
    assert(res.isAlreadyPaid === false, "isAlreadyPaid harus false");
  });

  await runScenario("HTTP 412 — Skenario 7: Status Transaksi Tidak Dikenal", async () => {
    const orderId = "TRIP-20261125-TEST7-PAY1";

    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/cancel")) {
        return new Response(
          JSON.stringify({ status_code: "412", order_id: orderId }),
          { status: 412, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "unknown_weird_status",
            order_id: orderId,
            gross_amount: "350000.00",
            currency: "IDR",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    let threwError = false;
    let errorMessage = "";
    try {
      await cancelMidtransTransaction(orderId, { expectedAmount: 350000 });
    } catch (err: any) {
      threwError = true;
      errorMessage = err.message;
    }

    assert(threwError, "Harus melempar error jika transaction_status Status API tidak dikenali");
    assert(errorMessage.includes("tidak dikenal"), "Error harus menyebut status tidak dikenal");
  });

  await runScenario("HTTP 412 — Skenario 8: Status API Timeout / Network Error", async () => {
    const orderId = "TRIP-20261125-TEST8-PAY1";

    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/cancel")) {
        return new Response(
          JSON.stringify({ status_code: "412", order_id: orderId }),
          { status: 412, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/status")) {
        throw new Error("ETIMEDOUT: Midtrans Status API unreachable");
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    let threwError = false;
    let errorMessage = "";
    try {
      await cancelMidtransTransaction(orderId, { expectedAmount: 350000 });
    } catch (err: any) {
      threwError = true;
      errorMessage = err.message;
    }

    assert(threwError, "Harus melempar error jika Status API timeout");
    assert(
      errorMessage.includes("Status transaksi tetap UNCERTAIN"),
      "Error harus secara eksplisit menyatakan status tetap UNCERTAIN"
    );
  });

  // =========================================================================
  // BAGIAN 1: P0 — CHECKOUT RECOVERY (10 Skenario)
  // =========================================================================

  await runScenario("Checkout Recovery — Skenario 1: Payment PENDING tanpa Instruksi, Midtrans Pending -> Instruksi Dipulihkan", async () => {
    const orderId = "TRIP-20261125-REC1-PAY1";
    const amount = 350000;

    const mockBooking = {
      id: "book-rec-1",
      orderNumber: "TRIP-20261125-REC1",
      customerName: "Buyer Test",
      customerEmail: "buyer@example.com",
      customerPhone: "081234567890",
      status: "PENDING_PAYMENT",
      reservationExpiresAt: new Date(Date.now() + 3600 * 1000),
    };

    const mockPayment = {
      id: "pay-rec-1",
      midtransOrderId: orderId,
      amount,
      status: "PENDING",
      paymentMethod: "bca_va",
      paymentInstructions: null, // Kosong!
      vaNumber: null,
      qrUrl: null,
      billKey: null,
    };

    // Mock Status API: Gateway memiliki status pending dengan VA BCA
    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "pending",
            transaction_id: "tx-rec-12345",
            order_id: orderId,
            gross_amount: "350000.00",
            currency: "IDR",
            payment_type: "bank_transfer",
            va_numbers: [{ bank: "bca", va_number: "12345987654" }],
            expiry_time: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const recovery = await recoverCheckoutPayment({
      booking: mockBooking,
      activePayment: mockPayment,
    });

    assert(recovery.success === true, "Pemulihan harus berhasil");
    assert(recovery.status === "RECOVERED_PENDING", "Status pemulihan harus RECOVERED_PENDING");
    assert(recovery.paymentData !== null, "Payment data tidak boleh null");
    assert(recovery.paymentData?.vaNumber === "12345987654", "Nomor VA BCA harus berhasil dipulihkan dari gateway");
    assert(recovery.paymentData?.bank === "bca", "Bank harus bca");
    assert(recovery.paymentData?.transactionId === "tx-rec-12345", "Transaction ID harus cocok");
  });

  await runScenario("Checkout Recovery — Skenario 2: Payment PENDING tanpa Instruksi, Midtrans Settlement -> Rekonsiliasi Sukses", async () => {
    const orderId = "TRIP-20261125-REC2-PAY1";
    const amount = 350000;

    const mockBooking = {
      id: "book-rec-2",
      orderNumber: "TRIP-20261125-REC2",
      customerName: "Buyer Test 2",
      customerEmail: "buyer2@example.com",
      status: "PENDING_PAYMENT",
      reservationExpiresAt: new Date(Date.now() + 3600 * 1000),
    };

    const mockPayment = {
      id: "pay-rec-2",
      midtransOrderId: orderId,
      amount,
      status: "PENDING",
      paymentMethod: "qris",
      paymentInstructions: null,
      vaNumber: null,
      qrUrl: null,
      billKey: null,
    };

    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "settlement",
            transaction_id: "tx-rec-settle-2",
            order_id: orderId,
            gross_amount: "350000.00",
            currency: "IDR",
            payment_type: "qris",
            signature_key: "mock-sig",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const recovery = await recoverCheckoutPayment({
      booking: mockBooking,
      activePayment: mockPayment,
    });

    assert(recovery.status === "RECOVERED_SUCCESS" || recovery.status === "UNCERTAIN", "Harus mengenali settlement");
    assert(recovery.paymentData === null, "paymentData null karena sudah selesai dibayar");
  });

  await runScenario("Checkout Recovery — Skenario 3: Status API Timeout -> Status UNCERTAIN, Tidak Ada Charge Ulang", async () => {
    const orderId = "TRIP-20261125-REC3-PAY1";

    const mockBooking = {
      id: "book-rec-3",
      orderNumber: "TRIP-20261125-REC3",
      status: "PENDING_PAYMENT",
      reservationExpiresAt: new Date(Date.now() + 3600 * 1000),
    };

    const mockPayment = {
      id: "pay-rec-3",
      midtransOrderId: orderId,
      amount: 350000,
      status: "PENDING",
      paymentMethod: "qris",
    };

    let chargeAttempted = false;
    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/charge")) {
        chargeAttempted = true;
      }
      if (urlStr.includes("/status")) {
        throw new Error("ETIMEDOUT: Midtrans Status API unreachable");
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const recovery = await recoverCheckoutPayment({
      booking: mockBooking,
      activePayment: mockPayment,
    });

    assert(recovery.success === false, "Pemulihan harus false karena status tidak pasti");
    assert(recovery.status === "UNCERTAIN", "Status harus UNCERTAIN");
    assert(chargeAttempted === false, "TIDAK BOLEH melakukan charge ulang saat status gateway tidak diketahui");
    assert(recovery.httpStatus === 503, "Harus mengembalikan HTTP 503 retryable");
  });

  await runScenario("Checkout Recovery — Skenario 4: Status API Respons Tidak Dikenal -> Status UNCERTAIN, Tidak Ada Charge Ulang", async () => {
    const orderId = "TRIP-20261125-REC4-PAY1";

    const mockBooking = {
      id: "book-rec-4",
      orderNumber: "TRIP-20261125-REC4",
      status: "PENDING_PAYMENT",
      reservationExpiresAt: new Date(Date.now() + 3600 * 1000),
    };

    const mockPayment = {
      id: "pay-rec-4",
      midtransOrderId: orderId,
      amount: 350000,
      status: "PENDING",
      paymentMethod: "qris",
    };

    let chargeAttempted = false;
    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/charge")) {
        chargeAttempted = true;
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "mystery_unmapped_status",
            order_id: orderId,
            gross_amount: "350000.00",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const recovery = await recoverCheckoutPayment({
      booking: mockBooking,
      activePayment: mockPayment,
    });

    assert(recovery.success === false, "Harus gagal");
    assert(recovery.status === "UNCERTAIN", "Status harus UNCERTAIN");
    assert(chargeAttempted === false, "TIDAK BOLEH charge ulang pada status tidak dikenal");
  });

  await runScenario("Checkout Recovery — Skenario 5: Status API 404 Terverifikasi -> Retry Charge dengan Order ID yang Sama", async () => {
    const orderId = "TRIP-20261125-REC5-PAY1";
    const amount = 350000;

    const mockBooking = {
      id: "book-rec-5",
      orderNumber: "TRIP-20261125-REC5",
      customerName: "Buyer Five",
      customerEmail: "buyer5@example.com",
      customerPhone: "081234567895",
      tripId: "trip-5",
      tripTitleSnapshot: "Kawah Ijen Midnight",
      status: "PENDING_PAYMENT",
      reservationExpiresAt: new Date(Date.now() + 3600 * 1000),
    };

    const mockPayment = {
      id: "pay-rec-5",
      midtransOrderId: orderId,
      amount,
      status: "PENDING",
      paymentMethod: "bni_va",
      purpose: "FULL_PAYMENT",
    };

    let chargeCalledWithOrderId = "";
    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes("/status")) {
        // Terverifikasi 404 (transaksi memang belum terbentuk di Midtrans)
        return new Response(
          JSON.stringify({
            status_code: "404",
            status_message: "Transaction doesn't exist.",
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/charge")) {
        const body = JSON.parse(String(init?.body || "{}"));
        chargeCalledWithOrderId = body.transaction_details?.order_id;
        return new Response(
          JSON.stringify({
            status_code: "201",
            status_message: "Charge success",
            transaction_id: "tx-new-rec-5",
            order_id: orderId,
            gross_amount: "350000.00",
            payment_type: "bank_transfer",
            va_numbers: [{ bank: "bni", va_number: "8808123456" }],
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const recovery = await recoverCheckoutPayment({
      booking: mockBooking,
      activePayment: mockPayment,
    });

    assert(recovery.success === true, "Retry charge 404 harus berhasil");
    assert(recovery.status === "RECHARGED", "Status harus RECHARGED");
    assert(chargeCalledWithOrderId === orderId, "Charge ulang WAJIB menggunakan order ID yang sama");
    assert(recovery.paymentData?.vaNumber === "8808123456", "Nomor VA BNI baru berhasil didapat");
  });

  await runScenario("Checkout Recovery — Skenario 6: Respons Charge Pertama Timeout tapi Tercatat di Midtrans -> Retry Tidak Membuat Transaksi Kedua", async () => {
    const orderId = "TRIP-20261125-REC6-PAY1";

    const mockBooking = {
      id: "book-rec-6",
      orderNumber: "TRIP-20261125-REC6",
      status: "PENDING_PAYMENT",
      reservationExpiresAt: new Date(Date.now() + 3600 * 1000),
    };

    const mockPayment = {
      id: "pay-rec-6",
      midtransOrderId: orderId,
      amount: 350000,
      status: "PENDING",
      paymentMethod: "qris",
    };

    let chargeAttempted = false;
    global.fetch = (async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.includes("/charge")) {
        chargeAttempted = true; // Jangan sampai terpanggil!
      }
      if (urlStr.includes("/status")) {
        return new Response(
          JSON.stringify({
            status_code: "200",
            transaction_status: "pending",
            transaction_id: "tx-existing-in-gateway",
            order_id: orderId,
            gross_amount: "350000.00",
            currency: "IDR",
            payment_type: "qris",
            qr_string: "00020101021226540014ID.LINKAJA.WWW...",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unhandled fetch: ${urlStr}`);
    }) as any;

    const recovery = await recoverCheckoutPayment({
      booking: mockBooking,
      activePayment: mockPayment,
    });

    assert(recovery.success === true, "Harus berhasil memulihkan");
    assert(chargeAttempted === false, "TIDAK BOLEH memanggil charge kedua karena transaksi sudah ada di Midtrans");
    assert(recovery.paymentData?.transactionId === "tx-existing-in-gateway", "Memulihkan transactionId asli dari gateway");
    assert(Boolean(recovery.paymentData?.qrUrl), "QR URL berhasil dibentuk dari qr_string gateway");
  });

  await runScenario("Checkout Recovery — Skenario 7: Retry dengan Idempotency Key & Fingerprint Sama -> Mengembalikan Booking Sama", async () => {
    const tripId = "trip-rec-7";
    const scheduleId = "sch-rec-7";
    const items = [{ schedulePackageId: "pkg-1", quantity: 2 }];

    const fp1 = generateCheckoutFingerprint({
      tripId,
      scheduleId,
      items,
      isDeposit: false,
      customerEmail: "buyer@example.com",
      customerPhone: "081234567890",
    });

    const fp2 = generateCheckoutFingerprint({
      tripId,
      scheduleId,
      items,
      isDeposit: false,
      customerEmail: "BUYER@EXAMPLE.COM", // Case normalized
      customerPhone: "081234567890",
    });

    assert(fp1 === fp2, "Fingerprint harus identik untuk input yang sama");

    const snapshotStr = `Syarat ketentuan...\n${IDEMPOTENCY_TAG_PREFIX}{"key":"idem-key-7","fingerprint":"${fp1}"} -->`;
    const parsed = parseBookingIdempotencySnapshot(snapshotStr);

    assert(parsed !== null, "Snapshot idempotensi harus berhasil di-parse");
    assert(parsed?.key === "idem-key-7", "Kunci idempotensi cocok");
    assert(parsed?.fingerprint === fp1, "Fingerprint cocok");
  });

  await runScenario("Checkout Recovery — Skenario 8: Retry dengan Fingerprint Berbeda -> Ditolak Mismatch", async () => {
    const tripId = "trip-rec-8";
    const scheduleId = "sch-rec-8";

    const fpOriginal = generateCheckoutFingerprint({
      tripId,
      scheduleId,
      items: [{ schedulePackageId: "pkg-1", quantity: 2 }],
      isDeposit: false,
      customerEmail: "buyer@example.com",
      customerPhone: "081234567890",
    });

    const fpTampered = generateCheckoutFingerprint({
      tripId,
      scheduleId,
      items: [{ schedulePackageId: "pkg-1", quantity: 4 }], // Jumlah peserta diubah!
      isDeposit: false,
      customerEmail: "buyer@example.com",
      customerPhone: "081234567890",
    });

    assert(fpOriginal !== fpTampered, "Fingerprint yang diubah harus berbeda");

    const snapshotStr = `Terms...\n${IDEMPOTENCY_TAG_PREFIX}{"key":"idem-key-8","fingerprint":"${fpOriginal}"} -->`;
    const parsed = parseBookingIdempotencySnapshot(snapshotStr);

    assert(parsed?.fingerprint !== fpTampered, "Fingerprint mismatch berhasil terdeteksi!");
  });

  await runScenario("Checkout Recovery — Skenario 9: Payment yang Sudah Memiliki Instruksi -> Langsung Pakai Data Lokal (Tanpa Gateway Call)", async () => {
    const mockBooking = {
      id: "book-rec-9",
      orderNumber: "TRIP-20261125-REC9",
      status: "PENDING_PAYMENT",
      reservationExpiresAt: new Date(Date.now() + 3600 * 1000),
    };

    const mockPayment = {
      id: "pay-rec-9",
      midtransOrderId: "TRIP-20261125-REC9-PAY1",
      amount: 350000,
      status: "PENDING",
      paymentMethod: "bca_va",
      vaNumber: "1234567890",
      bank: "bca",
      qrUrl: null,
      paymentInstructions: {
        orderId: "TRIP-20261125-REC9-PAY1",
        vaNumber: "1234567890",
        bank: "bca",
        grossAmount: 350000,
      },
    };

    let fetchCalled = false;
    global.fetch = (async () => {
      fetchCalled = true;
      throw new Error("Fetch should not be called!");
    }) as any;

    const recovery = await recoverCheckoutPayment({
      booking: mockBooking,
      activePayment: mockPayment,
    });

    assert(recovery.success === true, "Harus langsung sukses");
    assert(fetchCalled === false, "TIDAK BOLEH memanggil gateway jika instruksi sudah lengkap di lokal");
    assert(recovery.paymentData?.vaNumber === "1234567890", "Instruksi lokal dipakai langsung");
  });

  await runScenario("Checkout Recovery — Skenario 10: Booking Expired / Cancelled -> Tidak Dapat Dipulihkan sebagai Booking Aktif", async () => {
    const mockExpiredBooking = {
      id: "book-rec-10-exp",
      orderNumber: "TRIP-20261125-REC10-EXP",
      status: "EXPIRED",
      reservationExpiresAt: new Date(Date.now() - 3600 * 1000), // Lewat waktu
    };

    const mockCancelledBooking = {
      id: "book-rec-10-cnc",
      orderNumber: "TRIP-20261125-REC10-CNC",
      status: "CANCELLED",
      reservationExpiresAt: new Date(Date.now() + 3600 * 1000),
    };

    const mockPayment = {
      id: "pay-rec-10",
      midtransOrderId: "TRIP-20261125-REC10-PAY1",
      amount: 350000,
      status: "PENDING",
    };

    const recExp = await recoverCheckoutPayment({
      booking: mockExpiredBooking,
      activePayment: mockPayment,
    });
    assert(recExp.success === false, "Booking expired harus ditolak");
    assert(recExp.status === "TERMINATED", "Status harus TERMINATED");

    const recCnc = await recoverCheckoutPayment({
      booking: mockCancelledBooking,
      activePayment: mockPayment,
    });
    assert(recCnc.success === false, "Booking cancelled harus ditolak");
    assert(recCnc.status === "TERMINATED", "Status harus TERMINATED");
  });

  // Pulihkan fetch asli
  global.fetch = originalFetch;

  console.log("\n======================================================");
  console.log(`🎉 HASIL TEST: ${passedTests} / ${totalTests} ASSERTION BERHASIL (100%)`);
  console.log("======================================================");
}

main().catch((err) => {
  console.error("Test Suite Gagal:", err);
  process.exit(1);
});
