import { NextRequest, NextResponse } from "next/server";
import { formatAuthError } from "./auth";

/**
 * Mengurai body JSON dari request secara aman.
 * Mengembalikan `{ ok: true, data }` untuk JSON valid atau body kosong,
 * serta `{ ok: false, response }` (HTTP 400) untuk JSON rusak/tidak valid.
 */
export async function parseSafeJsonBody(
  request: NextRequest,
  allowEmpty = false
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  try {
    const raw = await request.text();
    if (!raw.trim()) {
      if (allowEmpty) {
        return { ok: true, data: {} };
      }
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body JSON wajib diisi." },
          { status: 400 }
        ),
      };
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body harus berupa objek JSON yang valid." },
          { status: 400 }
        ),
      };
    }

    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Format JSON pada request body tidak valid." },
        { status: 400 }
      ),
    };
  }
}

/**
 * Memetakan error dari service layer refund dan autentikasi ke status HTTP yang konsisten
 * tanpa membocorkan stack trace atau detail internal database.
 */
export function handleRefundApiError(
  error: unknown,
  contextLabel: string,
  fallbackMessage: string
): NextResponse {
  if (
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_")
  ) {
    throw error;
  }

  const authErr = formatAuthError(error);
  if (authErr.status !== 500) {
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }

  if (error instanceof Error) {
    const msg = error.message || fallbackMessage;
    const lower = msg.toLowerCase();

    if (
      lower.includes("tidak ditemukan") ||
      lower.includes("belum ada pengajuan refund")
    ) {
      return NextResponse.json({ error: msg }, { status: 404 });
    }

    if (lower.includes("tidak berhak")) {
      return NextResponse.json({ error: msg }, { status: 403 });
    }

    if (
      lower.includes("status saat ini adalah") ||
      lower.includes("telah selesai diproses") ||
      lower.includes("telah ditolak")
    ) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }

    if (
      lower.includes("wajib") ||
      lower.includes("minimal") ||
      lower.includes("maksimal") ||
      lower.includes("melebihi") ||
      lower.includes("negatif") ||
      lower.includes("tidak valid") ||
      lower.includes("gagal") ||
      lower.includes("belum dilengkapi") ||
      lower.includes("angka dan strip")
    ) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  }

  console.error(`[${contextLabel} error]:`, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}

/**
 * Select projection Prisma yang aman untuk data refund sisi buyer.
 * Tidak menyertakan audit internal admin (adminNotes, *ById, gatewayResponse).
 */
export const BUYER_SAFE_REFUND_SELECT = {
  id: true,
  status: true,
  requestedAmount: true,
  approvedAmount: true,
  processedAmount: true,
  reason: true,
  rejectionReason: true,
  requestedAt: true,
  approvedAt: true,
  rejectedAt: true,
  processedAt: true,
  transferProofUrl: true,
  bankName: true,
  accountNumber: true,
  accountHolderName: true,
} as const;

export interface BuyerSafeRefundRecord {
  id: string;
  status: string;
  requestedAmount: unknown;
  approvedAmount: unknown;
  processedAmount: unknown;
  reason: string;
  rejectionReason: string | null;
  requestedAt: Date;
  approvedAt: Date | null;
  rejectedAt: Date | null;
  processedAt: Date | null;
  transferProofUrl: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountHolderName: string | null;
}

/**
 * Menjaga agar field spesifik status (mis. rejectionReason, rejectedAt) hanya dikirim saat relevan
 * dan tidak ada field sensitif internal yang bocor ke response buyer.
 */
export function sanitizeBuyerRefund(refund: BuyerSafeRefundRecord) {
  return {
    id: refund.id,
    status: refund.status,
    requestedAmount: refund.requestedAmount,
    approvedAmount: refund.approvedAmount,
    processedAmount: refund.processedAmount,
    reason: refund.reason,
    rejectionReason:
      refund.status === "REJECTED" ? refund.rejectionReason : null,
    requestedAt: refund.requestedAt,
    approvedAt: refund.approvedAt,
    rejectedAt: refund.status === "REJECTED" ? refund.rejectedAt : null,
    processedAt: refund.processedAt,
    transferProofUrl: refund.transferProofUrl || null,
    bankName: refund.bankName,
    accountNumber: refund.accountNumber,
    accountHolderName: refund.accountHolderName,
  };
}
