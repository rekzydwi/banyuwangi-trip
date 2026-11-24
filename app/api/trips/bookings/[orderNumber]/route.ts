import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, formatAuthError } from "@/lib/auth";
import { reconcileTripPayment } from "@/lib/trip-service";

const bookingInclude = {
  trip: {
    select: {
      id: true,
      title: true,
      slug: true,
      coverImage: true,
      meetingPointName: true,
      meetingPointAddress: true,
      cancellationPolicy: true,
    },
  },
  schedule: {
    select: {
      id: true,
      departureDate: true,
      returnDate: true,
      status: true,
    },
  },
  items: true,
  payments: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      purpose: true,
      amount: true,
      status: true,
      paymentMethod: true,
      paymentChannel: true,
      midtransOrderId: true,
      midtransTransactionId: true,
      vaNumber: true,
      bank: true,
      billerCode: true,
      billKey: true,
      qrUrl: true,
      qrString: true,
      deepLinkUrl: true,
      expiryTime: true,
      paidAt: true,
      createdAt: true,
    },
  },
  refunds: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      requestedAmount: true,
      approvedAmount: true,
      processedAmount: true,
      status: true,
      reason: true,
      requestedAt: true,
      processedAt: true,
    },
  },
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ orderNumber: string }> }
) {
  try {
    const user = await requireUser();
    const { orderNumber } = await params;

    if (!orderNumber) {
      return NextResponse.json(
        { error: "Nomor pesanan wajib diisi" },
        { status: 400 }
      );
    }

    const booking = await prisma.tripBooking.findUnique({
      where: { orderNumber },
      include: bookingInclude,
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Pemesanan tidak ditemukan" },
        { status: 404 }
      );
    }

    // Only the buyer who booked or an admin can view details
    if (booking.buyerId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke pesanan ini" },
        { status: 403 }
      );
    }

    // Rekonsiliasi otomatis dengan Midtrans jika ada transaksi PENDING
    let reconciliationResult = null;
    const pendingPayment = booking.payments?.find(
      (p) => p.status === "PENDING" && p.midtransOrderId
    );

    if (pendingPayment?.midtransOrderId) {
      try {
        reconciliationResult = await reconcileTripPayment(pendingPayment.midtransOrderId);
      } catch (reconErr) {
        console.error(
          `[GET /api/trips/bookings/${orderNumber}] Gagal rekonsiliasi payment ${pendingPayment.midtransOrderId}:`,
          reconErr
        );
      }
    }

    // Jika berhasil direkonsiliasi dan status berubah, ambil booking terbaru
    let finalBooking = booking;
    if (reconciliationResult?.reconciled && reconciliationResult.status !== "PENDING") {
      const refreshedBooking = await prisma.tripBooking.findUnique({
        where: { orderNumber },
        include: bookingInclude,
      });
      if (refreshedBooking) {
        finalBooking = refreshedBooking;
      }
    }

    return NextResponse.json({
      data: finalBooking,
      reconciliation: reconciliationResult
        ? {
            reconciled: reconciliationResult.reconciled,
            status: reconciliationResult.status,
            alreadyProcessed: reconciliationResult.alreadyProcessed,
            message: reconciliationResult.message,
          }
        : undefined,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}
