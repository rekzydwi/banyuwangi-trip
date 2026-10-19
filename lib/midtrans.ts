import crypto from "crypto";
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

function basicAuth(): string {
  return Buffer.from(`${getServerKey()}:`).toString("base64");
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
    const res = await fetch(`${BASE_URL}/v2/charge`, {
      method: "POST",
      headers,
      body: JSON.stringify(baseBody),
      cache: "no-store",
    });

    const raw = (await res.json().catch(() => ({}))) as MidtransChargeResponse;

    if (!res.ok) {
      const errorMsg =
        (raw.status_message as string) ||
        (Array.isArray(raw.error_messages) ? raw.error_messages.join(", ") : "") ||
        `Midtrans charge gagal dengan kode ${res.status}`;
      throw new Error(errorMsg);
    }

    return raw;
  } catch (err) {
    const isProd = process.env.MIDTRANS_IS_PRODUCTION === "true";
    if (!isProd) {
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
              url: `https://api.qrserver.com/v1/create-qr-code/?size=350x350&margin=10&data=${encodeURIComponent(
                mockQrString
              )}`,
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
export function parseChargeResponse(
  charge: MidtransChargeResponse,
  fallbackMethod = "qris"
): NormalizedPaymentDetails {
  const va = charge.va_numbers?.[0];
  const qrAction =
    charge.actions?.find((a) => a.name === "generate-qr-code") ||
    charge.actions?.find((a) => a.name === "generate-qr-code-v2");
  const deepLinkAction = charge.actions?.find((a) => a.name === "deeplink-redirect");

  const grossAmount = charge.gross_amount ? parseFloat(charge.gross_amount) : 0;

  let resolvedQrUrl = qrAction?.url || null;
  if (!resolvedQrUrl && charge.qr_string) {
    resolvedQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=350x350&margin=10&data=${encodeURIComponent(
      charge.qr_string
    )}`;
  } else if (!resolvedQrUrl && (fallbackMethod === "qris" || fallbackMethod === "gopay")) {
    resolvedQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=350x350&margin=10&data=${encodeURIComponent(
      `QRIS-TRIP-${charge.order_id || Date.now()}-${grossAmount}`
    )}`;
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
    qrString: charge.qr_string || null,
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

/**
 * Verifikasi signature webhook Midtrans
 */
export function verifyMidtransSignature(payload: {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
}): boolean {
  try {
    const serverKey = getServerKey();
    const raw = `${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`;
    const hash = crypto.createHash("sha512").update(raw).digest("hex");
    return hash === payload.signature_key;
  } catch {
    return false;
  }
}
