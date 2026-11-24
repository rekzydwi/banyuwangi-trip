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

export async function POST(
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

    // Hanya buyer pemilik pesanan atau admin yang dapat menyinkronkan status
    if (booking.buyerId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke pesanan ini" },
        { status: 403 }
      );
    }

    // Cari transaksi pembayaran: utamakan status PENDING, atau pembayaran terakhir
    const pendingPayment = booking.payments?.find(
      (p) => p.status === "PENDING" && p.midtransOrderId
    );
    const targetPayment = pendingPayment || booking.payments?.[0];

    if (!targetPayment || !targetPayment.midtransOrderId) {
      return NextResponse.json(
        {
          error: "Tidak ditemukan catatan transaksi pembayaran untuk pesanan ini",
        },
        { status: 400 }
      );
    }

    // Jalankan rekonsiliasi ke Status API Midtrans
    const reconResult = await reconcileTripPayment(targetPayment.midtransOrderId);

    // Ambil data booking terbaru setelah proses rekonsiliasi
    const refreshedBooking = await prisma.tripBooking.findUnique({
      where: { orderNumber },
      include: bookingInclude,
    });

    return NextResponse.json({
      success: true,
      message:
        reconResult.message || "Status pembayaran berhasil disinkronkan",
      status: reconResult.status,
      reconciliation: reconResult,
      data: refreshedBooking || booking,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}
