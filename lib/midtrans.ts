import crypto from "crypto";
import QRCode from "qrcode";
import type {
  MidtransCustomer,
  MidtransItemDetail,
  MidtransTransactionStatus,
} from "@/types";

const IS_PRODUCTION = process.env.MIDTRANS_IS_PRODUCTION === "true";
const BASE_URL = IS_PRODUCTION
  ? process.env.MIDTRANS_PRODUCTION_BASE_URL ?? "https://api.midtrans.com"
  : process.env.MIDTRANS_SANDBOX_BASE_URL ?? "https://api.sandbox.midtrans.com";

export type MidtransPaymentMethod =
  | "qris"
  | "bca_va"
  | "bni_va"
  | "bri_va"
  | "permata_va"
  | "mandiri_va"
  | "gopay";

export interface MidtransChargeAction {
  name: string;
  method: string;
  url: string;
}

export interface MidtransChargeResponse {
  status_code?: string;
  status_message?: string;
  transaction_id?: string;
  order_id?: string;
  gross_amount?: string;
  currency?: string;
  payment_type?: string;
  transaction_time?: string;
  transaction_status?: string;
  fraud_status?: string;
  va_numbers?: Array<{ bank: string; va_number: string }>;
  permata_va_number?: string;
  biller_code?: string;
  bill_key?: string;
  bill_info1?: string;
  bill_info2?: string;
  actions?: MidtransChargeAction[];
  qr_string?: string;
  expiry_time?: string;
  [key: string]: unknown;
}

export interface NormalizedPaymentDetails {
  orderId: string;
  transactionId?: string;
  paymentMethod: string;
  paymentType: string;
  grossAmount: number;
  statusCode?: string;
  transactionStatus?: string;
  vaNumber?: string | null;
  bank?: string | null;
  billerCode?: string | null;
  billKey?: string | null;
  qrUrl?: string | null;
  qrString?: string | null;
  deepLinkUrl?: string | null;
  expiryTime?: string | null;
}

/**
 * Validasi apakah sebuah string merupakan format QRIS standar nasional (EMVCo).
 * Sesuai spesifikasi Bank Indonesia (ASPI / EMVCo):
 * - Diawali Tag 00 (Payload Format Indicator) bernilai "01": "000201"
 * - Panjang minimum payload QRIS adalah 30 karakter.
 */
export function isValidQrisString(qrString?: string | null): boolean {
  if (!qrString || typeof qrString !== "string") return false;
  const trimmed = qrString.trim();
  return trimmed.length >= 30 && trimmed.startsWith("000201");
}

/**
 * Generate QR code Data URL (PNG base64) secara lokal menggunakan library 'qrcode'.
 * Menjamin 100% offline, zero third-party request, tidak ada data transaksi yang bocor.
 */
export async function generateLocalQrDataUrl(qrString: string): Promise<string> {
  if (!isValidQrisString(qrString)) {
    throw new Error("QR string tidak valid atau tidak sesuai standar EMVCo QRIS");
  }
  return QRCode.toDataURL(qrString.trim(), {
    margin: 1,
    width: 350,
    errorCorrectionLevel: "M",
  });
}

export class MidtransChargeError extends Error {
  statusCode?: number;
  isUncertain: boolean;
  isDefiniteFailure: boolean;

  constructor(
    message: string,
    options?: { statusCode?: number; isUncertain?: boolean; isDefiniteFailure?: boolean }
  ) {
    super(message);
    this.name = "MidtransChargeError";
    this.statusCode = options?.statusCode;
    this.isUncertain = options?.isUncertain ?? false;
    this.isDefiniteFailure = options?.isDefiniteFailure ?? false;
  }
}

function getServerKey(): string {
  const key = process.env.MIDTRANS_SERVER_KEY?.trim() || "";
  if (!key) {
    if (process.env.NODE_ENV !== "production") {
      return "SB-Mid-server-dummy-key";
    }
    throw new Error("MIDTRANS_SERVER_KEY belum dikonfigurasi di environment");
  }
  return key;
}

function getSignatureSecretKeys(): { current: string; old?: string } {
  const current = process.env.MIDTRANS_SIGNATURE_SECRET_KEY?.trim() || "";
  const old = process.env.MIDTRANS_SIGNATURE_SECRET_KEY_OLD?.trim() || undefined;
  return { current, old };
}

function basicAuth(): string {
  return Buffer.from(`${getServerKey()}:`).toString("base64");
}

export function getMidtransBasicAuth(): string {
  return basicAuth();
}

/**
 * Buat pembayaran langsung (Core API) tanpa popup Midtrans Snap.
 * Mendukung QRIS, BCA VA, BNI VA, BRI VA, Permata VA, Mandiri Bill, dan GoPay.
 */
export async function createMidtransCharge({
  orderId,
  amount,
  paymentMethod,
  customer,
  itemDetails,
}: {
  orderId: string;
  amount: number;
  paymentMethod: string;
  customer: MidtransCustomer;
  itemDetails?: MidtransItemDetail[];
}): Promise<MidtransChargeResponse> {
  const auth = basicAuth();
  const normalizedMethod = paymentMethod.toLowerCase();

  const items: MidtransItemDetail[] =
    itemDetails && itemDetails.length > 0
      ? itemDetails
      : [
          {
            id: orderId,
            name: "Pembayaran Trip Banyuwangi",
            price: Math.round(amount),
            quantity: 1,
          },
        ];

  const baseBody: Record<string, unknown> = {
    transaction_details: {
      order_id: orderId,
      gross_amount: Math.round(amount),
    },
    customer_details: {
      first_name: customer.first_name || customer.email.split("@")[0],
      last_name: customer.last_name || "",
      email: customer.email,
      phone: customer.phone || "",
    },
    item_details: items,
    custom_expiry: {
      expiry_duration: 24,
      unit: "hour",
    },
  };

  if (normalizedMethod === "qris") {
    baseBody.payment_type = "qris";
    baseBody.qris = { acquirer: "gopay" };
  } else if (normalizedMethod === "bca" || normalizedMethod === "bca_va") {
    baseBody.payment_type = "bank_transfer";
    baseBody.bank_transfer = { bank: "bca" };
  } else if (normalizedMethod === "bni" || normalizedMethod === "bni_va") {
    baseBody.payment_type = "bank_transfer";
    baseBody.bank_transfer = { bank: "bni" };
  } else if (normalizedMethod === "bri" || normalizedMethod === "bri_va") {
    baseBody.payment_type = "bank_transfer";
    baseBody.bank_transfer = { bank: "bri" };
  } else if (normalizedMethod === "permata" || normalizedMethod === "permata_va") {
    baseBody.payment_type = "permata";
  } else if (
    normalizedMethod === "mandiri" ||
    normalizedMethod === "mandiri_va" ||
    normalizedMethod === "echannel"
  ) {
    baseBody.payment_type = "echannel";
    baseBody.echannel = {
      bill_info1: "Trip Banyuwangi",
      bill_info2: "Pembayaran Reservasi Trip",
    };
  } else if (normalizedMethod === "gopay") {
    baseBody.payment_type = "gopay";
  } else {
    baseBody.payment_type = "qris";
    baseBody.qris = { acquirer: "gopay" };
  }

  const overrideNotification = process.env.MIDTRANS_NOTIFICATION_URL?.trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Basic ${auth}`,
  };

  if (overrideNotification && overrideNotification.startsWith("http")) {
    headers["X-Override-Notification"] = overrideNotification;
  }

  try {
    let res: Response;
    try {
      res = await fetch(`${BASE_URL}/v2/charge`, {
        method: "POST",
        headers,
        body: JSON.stringify(baseBody),
        cache: "no-store",
      });
    } catch (netErr) {
      throw new MidtransChargeError(
        `Gagal menghubungi gateway Midtrans (network error/timeout): ${
          netErr instanceof Error ? netErr.message : String(netErr)
        }`,
        { isUncertain: true }
      );
    }

    const raw = (await res.json().catch(() => ({}))) as MidtransChargeResponse;

    if (!res.ok) {
      const errorMsg =
        (raw.status_message as string) ||
        (Array.isArray(raw.error_messages) ? raw.error_messages.join(", ") : "") ||
        `Midtrans charge gagal dengan kode ${res.status}`;
      
      const is5xx = res.status >= 500;
      const is406 = res.status === 406;
      throw new MidtransChargeError(errorMsg, {
        statusCode: res.status,
        isUncertain: is5xx || is406,
        isDefiniteFailure: !is5xx && !is406,
      });
    }

    return raw;
  } catch (err) {
    if (err instanceof MidtransChargeError) {
      const isProd = process.env.MIDTRANS_IS_PRODUCTION === "true";
      const allowFallback =
        !isProd &&
        process.env.MIDTRANS_DISABLE_FALLBACK !== "true" &&
        getServerKey().includes("dummy");

      if (!allowFallback) {
        throw err;
      }
    }
    const isProd = process.env.MIDTRANS_IS_PRODUCTION === "true";
    if (!isProd && process.env.MIDTRANS_DISABLE_FALLBACK !== "true") {
      console.warn(
        `[Midtrans Charge Warning] Menggunakan sandbox fallback response testing: ${
          err instanceof Error ? err.message : "Network/Config"
        }`
      );
      const mockTxId = `sandbox-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const cleanOrderNum =
        orderId.replace(/[^0-9]/g, "").slice(-8) || String(Date.now()).slice(-8);

      if (normalizedMethod === "qris" || normalizedMethod === "gopay") {
        const mockQrString = `00020101021226540014ID.LINKAJA.WWW011893600911002230683602150000000000000000303UMI51440014ID.CO.QRIS.WWW0215ID102002100000303UMI5204581253033605802ID5919TRIP BANYUWANGI6009BANYUWANGI61056841162070703A016304`;
        const localMockDataUrl = await generateLocalQrDataUrl(mockQrString);
        return {
          status_code: "201",
          status_message: "Sandbox QRIS charge created (fallback)",
          transaction_id: mockTxId,
          order_id: orderId,
          gross_amount: String(Math.round(amount)),
          payment_type: "qris",
          transaction_time: new Date().toISOString(),
          transaction_status: "pending",
          actions: [
            {
              name: "generate-qr-code",
              method: "GET",
              url: localMockDataUrl,
            },
          ],
          qr_string: mockQrString,
        };
      }

      if (normalizedMethod.includes("mandiri") || normalizedMethod === "echannel") {
        return {
          status_code: "201",
          status_message: "Sandbox Mandiri Bill created (fallback)",
          transaction_id: mockTxId,
          order_id: orderId,
          gross_amount: String(Math.round(amount)),
          payment_type: "echannel",
          transaction_time: new Date().toISOString(),
          transaction_status: "pending",
          biller_code: "70012",
          bill_key: `99${cleanOrderNum}`,
        };
      }

      const bankPrefix: Record<string, string> = {
        bca: "12345",
        bni: "8808",
        bri: "128",
        permata: "8528",
      };
      const bankName = normalizedMethod.replace("_va", "").toLowerCase();
      const prefix = bankPrefix[bankName] || "8888";
      const mockVa = `${prefix}${cleanOrderNum}`;

      return {
        status_code: "201",
        status_message: `Sandbox ${bankName.toUpperCase()} VA created (fallback)`,
        transaction_id: mockTxId,
        order_id: orderId,
        gross_amount: String(Math.round(amount)),
        payment_type: "bank_transfer",
        transaction_time: new Date().toISOString(),
        transaction_status: "pending",
        va_numbers: [{ bank: bankName, va_number: mockVa }],
      };
    }

    throw err;
  }
}

/**
 * Normalisasi respon charge Midtrans agar mudah dikonsumsi frontend
 */
export async function parseChargeResponse(
  charge: MidtransChargeResponse,
  fallbackMethod = "qris"
): Promise<NormalizedPaymentDetails> {
  const va = charge.va_numbers?.[0];
  const qrAction =
    charge.actions?.find((a) => a.name === "generate-qr-code") ||
    charge.actions?.find((a) => a.name === "generate-qr-code-v2");
  const deepLinkAction = charge.actions?.find((a) => a.name === "deeplink-redirect");

  const grossAmount = charge.gross_amount ? parseFloat(charge.gross_amount) : 0;

  let resolvedQrUrl: string | null = null;
  const rawQrString = charge.qr_string || null;

  if (isValidQrisString(rawQrString)) {
    // Generate QR lokal in-memory dari qr_string asli Midtrans secara 100% aman offline
    try {
      resolvedQrUrl = await generateLocalQrDataUrl(rawQrString!);
    } catch (qrErr) {
      console.error("[parseChargeResponse] Gagal generate local QR data URL:", qrErr);
      resolvedQrUrl = null;
    }
  } else if (
    qrAction?.url &&
    (qrAction.url.startsWith("https://api.midtrans.com") ||
      qrAction.url.startsWith("https://api.sandbox.midtrans.com") ||
      qrAction.url.startsWith("data:image/"))
  ) {
    // URL resmi langsung dari Midtrans gateway atau local data URL
    resolvedQrUrl = qrAction.url;
  } else {
    // KEAMANAN & INTEGRITAS:
    // 1. DILARANG menggunakan qr generator eksternal (api.qrserver.com)
    // 2. DILARANG membuat string palsu/dummy
    // Biarkan resolvedQrUrl = null agar frontend menampilkan instruksi belum siap & tombol pemulihan.
    resolvedQrUrl = null;
  }

  let resolvedVaNumber = va?.va_number || charge.permata_va_number || null;
  if (!resolvedVaNumber && charge.biller_code && charge.bill_key) {
    resolvedVaNumber = `${charge.biller_code} / ${charge.bill_key}`;
  } else if (!resolvedVaNumber && charge.bill_key) {
    resolvedVaNumber = charge.bill_key;
  }

  return {
    orderId: charge.order_id || "",
    transactionId: charge.transaction_id || undefined,
    paymentMethod: fallbackMethod,
    paymentType: charge.payment_type || fallbackMethod,
    grossAmount: isNaN(grossAmount) ? 0 : grossAmount,
    statusCode: charge.status_code,
    transactionStatus: charge.transaction_status,
    vaNumber: resolvedVaNumber,
    bank: va?.bank || (charge.payment_type === "permata" ? "permata" : null),
    billerCode: charge.biller_code || null,
    billKey: charge.bill_key || null,
    qrUrl: resolvedQrUrl,
    qrString: isValidQrisString(rawQrString) ? rawQrString : null,
    deepLinkUrl: deepLinkAction?.url || null,
    expiryTime: charge.expiry_time || null,
  };
}

/**
 * Cek status transaksi langsung dari Midtrans API
 */
export async function getMidtransStatus(
  orderId: string
): Promise<MidtransTransactionStatus> {
  const auth = basicAuth();
  const res = await fetch(`${BASE_URL}/v2/${encodeURIComponent(orderId)}/status`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Basic ${auth}`,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Midtrans status gagal: ${res.status} ${txt}`);
  }

  return (await res.json()) as MidtransTransactionStatus;
}

export interface MidtransStatusCheckResult {
  isFound: boolean;
  isUncertain: boolean;
  statusCode?: string;
  transactionStatus?: string;
  data?: MidtransTransactionStatus;
  error?: string;
}

/**
 * Cek status transaksi langsung dari Midtrans API secara komprehensif.
 * Membedakan transaksi yang ditemukan (200), transaksi tidak ada (404),
 * dan ketidakpastian gateway/jaringan (5xx / timeout) dengan retry backoff terkontrol.
 */
export async function checkMidtransStatus(
  orderId: string,
  options?: { retries?: number; retryDelayMs?: number }
): Promise<MidtransStatusCheckResult> {
  const maxRetries = options?.retries ?? 1;
  const retryDelay = options?.retryDelayMs ?? 1000;
  let attempt = 0;

  while (attempt <= maxRetries) {
    const auth = basicAuth();
    let res: Response;
    try {
      res = await fetch(`${BASE_URL}/v2/${encodeURIComponent(orderId)}/status`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${auth}`,
        },
        cache: "no-store",
      });
    } catch (netErr) {
      if (attempt < maxRetries) {
        attempt++;
        await new Promise((r) => setTimeout(r, retryDelay));
        continue;
      }
      return {
        isFound: false,
        isUncertain: true,
        error: `Network timeout/unreachable: ${
          netErr instanceof Error ? netErr.message : String(netErr)
        }`,
      };
    }

    let body: Record<string, unknown> = {};
    try {
      body = (await res.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }

    const statusCode = String(body.status_code || res.status);
    const transactionStatus = String(body.transaction_status || "").toLowerCase();

    // 1. Ditemukan dan valid di gateway (HTTP 200 atau memiliki transaction_status)
    if (res.ok && (statusCode === "200" || Boolean(transactionStatus))) {
      return {
        isFound: true,
        isUncertain: false,
        statusCode,
        transactionStatus,
        data: (body as unknown) as MidtransTransactionStatus,
      };
    }

    // 2. HTTP 404: Jika attempt < maxRetries, coba backoff sekali lagi
    if (res.status === 404 || statusCode === "404") {
      if (attempt < maxRetries) {
        attempt++;
        await new Promise((r) => setTimeout(r, retryDelay));
        continue;
      }
      return {
        isFound: false,
        isUncertain: false,
        statusCode: "404",
        error: (body.status_message as string) || "Transaction doesn't exist.",
      };
    }

    // 3. HTTP 5xx: Midtrans server error (Status Tidak Diketahui / Uncertain)
    if (res.status >= 500) {
      if (attempt < maxRetries) {
        attempt++;
        await new Promise((r) => setTimeout(r, retryDelay));
        continue;
      }
      return {
        isFound: false,
        isUncertain: true,
        statusCode,
        error: (body.status_message as string) || `Gateway server error (${res.status})`,
      };
    }

    // 4. Status lainnya (4xx selain 404)
    return {
      isFound: false,
      isUncertain: false,
      statusCode,
      error: (body.status_message as string) || `Gateway rejected status (${statusCode})`,
    };
  }

  return {
    isFound: false,
    isUncertain: true,
    error: "Retry attempts exhausted without status determination",
  };
}

export interface MidtransCancelResult {
  success: boolean;
  statusCode: string;
  statusMessage: string;
  gatewayStatus?: string;
  isAlreadyCancelled: boolean;
  isAlreadyPaid: boolean;
  isAlreadyExpired: boolean;
  rawResponse?: Record<string, unknown>;
}

export interface CancelMidtransOptions {
  expectedAmount?: number;
  expectedCurrency?: string;
}

/**
 * Batalkan transaksi langsung ke Midtrans API (Cancel endpoint).
 * Menangani respon HTTP 200, HTTP 412 (sudah cancel, sudah bayar, sudah expire),
 * HTTP 404 (tidak ditemukan), dan network error secara fail-safe.
 */
export async function cancelMidtransTransaction(
  orderId: string,
  options?: CancelMidtransOptions
): Promise<MidtransCancelResult> {
  const auth = basicAuth();
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/v2/${encodeURIComponent(orderId)}/cancel`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${auth}`,
      },
      cache: "no-store",
    });
  } catch (netErr) {
    throw new Error(
      `Gagal menghubungi gateway pembayaran (network error/timeout): ${
        netErr instanceof Error ? netErr.message : String(netErr)
      }`
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const statusCode = String(body.status_code || res.status);
  const statusMessage = String(body.status_message || res.statusText || "");
  const transactionStatus = String(body.transaction_status || "").toLowerCase();
  const lowerMsg = statusMessage.toLowerCase();

  // Validasi kesesuaian order_id jika disertakan di dalam body respons gateway
  if (body.order_id && String(body.order_id).trim() !== String(orderId).trim()) {
    throw new Error(
      `Respons pembatalan tidak valid: order_id gateway ('${body.order_id}') tidak cocok dengan lokal ('${orderId}')`
    );
  }

  // 1. Sukses membatalkan secara normal (HTTP 200/201)
  if (res.ok && (statusCode === "200" || statusCode === "201")) {
    // Validasi ketat: order_id wajib ada pada respons 200 dan cocok dengan orderId yang dibatalkan
    if (!body.order_id || String(body.order_id).trim() !== String(orderId).trim()) {
      throw new Error(
        `Respons pembatalan tidak valid: order_id gateway ('${body.order_id || "kosong"}') tidak cocok dengan lokal ('${orderId}')`
      );
    }

    // Validasi ketat: transaction_status wajib 'cancel'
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

  // 2. Analisis HTTP 412 (Precondition Failed)
  if (res.status === 412 || statusCode === "412") {
    // Sesuai audit Tahap 2.3.5 & Tahap 2.2: Jangan menyimpulkan status transaksi hanya berdasarkan teks pesan error.
    // Lakukan pemeriksaan ground truth ke Status API Midtrans!
    try {
      const statusRes = await checkMidtransStatus(orderId, { retries: 0 });
      if (statusRes.isFound && statusRes.data) {
        // 1. Validasi order_id respons gateway wajib sama persis dengan midtransOrderId lokal
        if (
          !statusRes.data.order_id ||
          String(statusRes.data.order_id).trim() !== String(orderId).trim()
        ) {
          console.error(
            `[cancelMidtransTransaction] Order ID mismatch pada cancel 412: gateway='${statusRes.data.order_id}', lokal='${orderId}'`
          );
          throw new Error(
            `Respons Status API pada cancel 412 tidak valid: order_id gateway ('${statusRes.data.order_id || "kosong"}') tidak cocok dengan lokal ('${orderId}')`
          );
        }

        // 2. Validasi gross_amount respons gateway wajib sama dengan nominal lokal (integer cents)
        if (options?.expectedAmount !== undefined && options.expectedAmount !== null) {
          const rawGross = (statusRes.data as any).gross_amount;
          const receivedAmount = Number(rawGross);
          const expectedAmount = Number(options.expectedAmount);

          if (
            !Number.isFinite(receivedAmount) ||
            isNaN(receivedAmount) ||
            !Number.isFinite(expectedAmount) ||
            isNaN(expectedAmount)
          ) {
            console.error(
              `[cancelMidtransTransaction] Gross amount tidak numerik pada cancel 412: received=${receivedAmount}, expected=${expectedAmount}`
            );
            throw new Error(
              `Gross amount Status API pada cancel 412 tidak valid: received=${receivedAmount}, expected=${expectedAmount}`
            );
          }

          const centsReceived = Math.round(receivedAmount * 100);
          const centsExpected = Math.round(expectedAmount * 100);
          const amountDiff = Math.abs(receivedAmount - expectedAmount);

          if (centsReceived !== centsExpected || amountDiff >= 0.001) {
            console.error(
              `[cancelMidtransTransaction] Gross amount mismatch pada cancel 412: gateway=${receivedAmount}, lokal=${expectedAmount}`
            );
            throw new Error(
              `Validasi gross_amount gagal pada cancel 412: nominal gateway (${receivedAmount}) tidak cocok dengan nominal lokal (${expectedAmount})`
            );
          }
        }

        // 3. Validasi currency jika disediakan
        const rawCurrency = (statusRes.data as any).currency;
        if (rawCurrency) {
          const currencyStr = String(rawCurrency).trim().toUpperCase();
          const expectedCur = (options?.expectedCurrency || "IDR").toUpperCase();
          if (currencyStr !== expectedCur) {
            throw new Error(
              `Validasi currency gagal pada cancel 412: currency gateway (${currencyStr}) tidak cocok dengan lokal (${expectedCur})`
            );
          }
        }

        const actualStatus = (
          statusRes.transactionStatus ||
          statusRes.data.transaction_status ||
          ""
        ).toLowerCase();

        // 4. Validasi status transaksi merupakan status yang valid dan dikenali
        const recognizedStatuses = [
          "settlement",
          "capture",
          "cancel",
          "expire",
          "deny",
          "pending",
        ];
        if (!recognizedStatuses.includes(actualStatus)) {
          throw new Error(
            `Cancel 412 diterima tetapi transaction_status dari Status API tidak dikenal: '${actualStatus}'`
          );
        }

        // Kasus A: settlement atau capture (transaksi sudah berhasil dibayar)
        // SANGAT PENTING: Jangan tandai CANCELLED/FAILED dan jangan buat transaksi baru!
        if (actualStatus === "settlement" || actualStatus === "capture") {
          return {
            success: false,
            statusCode: "412",
            statusMessage: statusMessage || `Transaksi sudah ${actualStatus} di gateway`,
            gatewayStatus: actualStatus,
            isAlreadyCancelled: false,
            isAlreadyPaid: true,
            isAlreadyExpired: false,
            rawResponse: body,
          };
        }

        // Kasus B: cancel (transaksi sudah dibatalkan sebelumnya di Midtrans)
        if (actualStatus === "cancel") {
          return {
            success: true,
            statusCode: "412",
            statusMessage: statusMessage || "Transaksi sudah dibatalkan sebelumnya di gateway",
            gatewayStatus: "cancel",
            isAlreadyCancelled: true,
            isAlreadyPaid: false,
            isAlreadyExpired: false,
            rawResponse: body,
          };
        }

        // Kasus C: expire (transaksi sudah kedaluwarsa di Midtrans)
        if (actualStatus === "expire") {
          return {
            success: true,
            statusCode: "412",
            statusMessage: statusMessage || "Transaksi sudah kedaluwarsa di gateway",
            gatewayStatus: "expire",
            isAlreadyCancelled: false,
            isAlreadyPaid: false,
            isAlreadyExpired: true,
            rawResponse: body,
          };
        }

        // Kasus D: deny (transaksi ditolak oleh sistem fraud / payment provider)
        if (actualStatus === "deny") {
          return {
            success: true,
            statusCode: "412",
            statusMessage: statusMessage || "Transaksi ditolak (deny) di gateway",
            gatewayStatus: "deny",
            isAlreadyCancelled: true,
            isAlreadyPaid: false,
            isAlreadyExpired: false,
            rawResponse: body,
          };
        }

        // Kasus E: pending (transaksi masih aktif di gateway, pembatalan tidak berhasil)
        // Transaksi belum terbukti dibatalkan!
        if (actualStatus === "pending") {
          return {
            success: false,
            statusCode: "412",
            statusMessage: statusMessage || "Pembatalan ditolak: transaksi masih berstatus pending di gateway",
            gatewayStatus: "pending",
            isAlreadyCancelled: false,
            isAlreadyPaid: false,
            isAlreadyExpired: false,
            rawResponse: body,
          };
        }
      }

      // Jika Status API mengembalikan not_found (404)
      if (!statusRes.isFound && statusRes.statusCode === "404") {
        return {
          success: false,
          statusCode: "404",
          statusMessage: "Cancel mengembalikan 412 tetapi transaksi tidak ditemukan di Status API",
          gatewayStatus: "not_found",
          isAlreadyCancelled: false,
          isAlreadyPaid: false,
          isAlreadyExpired: false,
          rawResponse: body,
        };
      }

      // Jika Status API gagal / error / uncertain
      throw new Error(
        `Cancel 412 diterima tetapi Status API tidak dapat memastikan status transaksi (${statusRes.error || "Uncertain"})`
      );
    } catch (statusErr) {
      // Jika pemeriksaan Status API gagal/timeout saat menangani 412:
      // Fail-safe: lempar error agar penangan rekonsiliasi mempertahankan status UNCERTAIN
      throw new Error(
        `Cancel 412 diterima tetapi Status API gagal diakses atau tidak valid: ${
          statusErr instanceof Error ? statusErr.message : String(statusErr)
        }. Status transaksi tetap UNCERTAIN.`
      );
    }
  }

  // 3. Transaksi tidak ditemukan di gateway (404)
  if (res.status === 404 || statusCode === "404") {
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

  // Kasus lainnya yang tidak dapat dipastikan statusnya: fail-safe throw error
  throw new Error(`Midtrans cancel ditolak (${statusCode}): ${statusMessage}`);
}

/**
 * Verifikasi signature webhook dan Status API Midtrans.
 * Sesuai dokumentasi resmi Midtrans per 28 Oktober 2026:
 * - Server Key digunakan untuk Basic Authentication API.
 * - Signature Secret Key (MIDTRANS_SIGNATURE_SECRET_KEY) digunakan untuk memverifikasi signature.
 * - MIDTRANS_SIGNATURE_SECRET_KEY_OLD didukung selama masa transisi rotasi key.
 * Rumus resmi: SHA512(order_id + status_code + gross_amount + SignatureSecretKey)
 */
export function verifyMidtransSignature(payload: {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
}): boolean {
  try {
    const { current, old } = getSignatureSecretKeys();
    if (!current) {
      console.warn(
        `[verifyMidtransSignature] MIDTRANS_SIGNATURE_SECRET_KEY belum dikonfigurasi. Verifikasi signature untuk order ${payload.order_id} ditolak.`
      );
      return false;
    }
    if (!payload.signature_key || typeof payload.signature_key !== "string") {
      return false;
    }

    const targetSignature = payload.signature_key.trim().toLowerCase();

    // 1. Verifikasi dengan key terbaru (current)
    const rawCurrent = `${payload.order_id}${payload.status_code}${payload.gross_amount}${current}`;
    const hashCurrent = crypto.createHash("sha512").update(rawCurrent).digest("hex");
    if (hashCurrent.toLowerCase() === targetSignature) {
      return true;
    }

    // 2. Jika key lama dikonfigurasi (masa transisi rotasi key), verifikasi dengan key lama
    if (old) {
      const rawOld = `${payload.order_id}${payload.status_code}${payload.gross_amount}${old}`;
      const hashOld = crypto.createHash("sha512").update(rawOld).digest("hex");
      if (hashOld.toLowerCase() === targetSignature) {
        return true;
      }
    }

    return false;
  } catch {
    return false;
  }
}
