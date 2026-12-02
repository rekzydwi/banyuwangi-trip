import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireBuyer, extractAuthToken } from "@/lib/auth";
import { TripRefundBankAccountSchema } from "@/lib/trip-validators";
import { updateTripRefundBankAccount } from "@/lib/trip-service";
import {
  parseSafeJsonBody,
  handleRefundApiError,
  sanitizeBuyerRefund,
} from "@/lib/refund-api-helpers";

/**
 * POST /api/trips/bookings/[orderNumber]/refund-bank-account
 * Memperbarui informasi rekening bank tujuan transfer refund milik buyer.
 * - buyerId wajib diambil dari sesi terautentikasi (bukan dari body).
 * - Jika refund berstatus APPROVED, service akan mengembalikan status ke REQUESTED
 *   untuk verifikasi ulang admin.
 * - Tidak mengizinkan perubahan setelah refund PROCESSED atau REJECTED (409 Conflict).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderNumber: string }> }
) {
  try {
    const user = await requireBuyer(extractAuthToken(request));
    const { orderNumber } = await params;

    const cleanOrderNumber = orderNumber?.trim();
    if (!cleanOrderNumber || !/^[A-Za-z0-9_-]{3,64}$/.test(cleanOrderNumber)) {
      return NextResponse.json(
        { error: "Format nomor pesanan tidak valid." },
        { status: 400 }
      );
    }

    const bodyResult = await parseSafeJsonBody(request, false);
    if (!bodyResult.ok) {
      return bodyResult.response;
    }

    // Abaikan buyerId/bookingId dari body client agar tidak bisa dimanipulasi
    const { buyerId: _ignoredBuyerId, bookingId: _ignoredBookingId, ...safeBody } =
      bodyResult.data;

    const parsed = TripRefundBankAccountSchema.safeParse(safeBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi data rekening bank gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const booking = await prisma.tripBooking.findUnique({
      where: { orderNumber: cleanOrderNumber },
      select: {
        id: true,
        buyerId: true,
        refunds: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Pemesanan tidak ditemukan." },
        { status: 404 }
      );
    }

    // Strict ownership check: hanya pemilik booking yang boleh mengubah rekening refund
    if (booking.buyerId !== user.id) {
      return NextResponse.json(
        { error: "Anda tidak berhak mengubah informasi rekening untuk pesanan ini." },
        { status: 403 }
      );
    }

    let targetRefundId: string | undefined = parsed.data.refundId;

    if (targetRefundId) {
      const requestedRefund = await prisma.tripRefund.findUnique({
        where: { id: targetRefundId },
        select: {
          id: true,
          bookingId: true,
          booking: { select: { buyerId: true } },
        },
      });

      if (!requestedRefund) {
        return NextResponse.json(
          { error: "Data refund tidak ditemukan." },
          { status: 404 }
        );
      }

      if (
        requestedRefund.booking.buyerId !== user.id ||
        requestedRefund.bookingId !== booking.id
      ) {
        return NextResponse.json(
          { error: "Anda tidak berhak mengubah informasi rekening untuk pesanan ini." },
          { status: 403 }
        );
      }
    } else {
      if (booking.refunds.length === 0) {
        return NextResponse.json(
          { error: "Belum ada pengajuan refund untuk pemesanan ini." },
          { status: 404 }
        );
      }

      // Prioritaskan pengajuan aktif (REQUESTED/APPROVED); jika tidak ada, gunakan
      // pengajuan terbaru agar service menolak mutasi PROCESSED/REJECTED dengan tepat (409).
      const activeRefund = booking.refunds.find(
        (r) => r.status === "REQUESTED" || r.status === "APPROVED"
      );
      targetRefundId = activeRefund ? activeRefund.id : booking.refunds[0].id;
    }

    const result = await updateTripRefundBankAccount(user.id, {
      refundId: targetRefundId,
      bookingId: booking.id,
      bankName: parsed.data.bankName,
      accountNumber: parsed.data.accountNumber,
      accountHolderName: parsed.data.accountHolderName,
    });

    return NextResponse.json({
      message: result.message,
      data: sanitizeBuyerRefund(result.refund),
    });
  } catch (error) {
    return handleRefundApiError(
      error,
      "POST /api/trips/bookings/[orderNumber]/refund-bank-account",
      "Gagal memperbarui informasi rekening bank refund"
    );
  }
}
