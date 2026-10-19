import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireBuyer, formatAuthError } from "@/lib/auth";
import { createMidtransCharge, parseChargeResponse } from "@/lib/midtrans";
import { Prisma } from "@prisma/client";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderNumber: string }> }
) {
  try {
    const user = await requireBuyer();
    const { orderNumber } = await params;

    const body = await request.json();
    const paymentMethod = body.paymentMethod || "qris";

    const booking = await prisma.tripBooking.findUnique({
      where: { orderNumber },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Pemesanan tidak ditemukan" },
        { status: 404 }
      );
    }

    if (booking.buyerId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Anda tidak berhak mengakses pesanan ini" },
        { status: 403 }
      );
    }

    const canPay =
      booking.status === "PENDING_PAYMENT" ||
      (booking.status === "CONFIRMED" &&
        booking.paymentStatus === "PARTIALLY_PAID" &&
        Number(booking.paidAmount) < Number(booking.totalAmount));

    if (!canPay) {
      const detail =
        booking.paymentStatus === "FULLY_PAID"
          ? "Pesanan ini sudah lunas sepenuhnya"
          : `Pesanan tidak dapat dibayar karena status saat ini: ${booking.status}`;
      return NextResponse.json({ error: detail }, { status: 400 });
    }

    if (booking.approvalStatus === "PENDING") {
      return NextResponse.json(
        {
          error:
            "Pesanan ini masih menunggu persetujuan admin untuk jadwal last-minute. Pembayaran baru dapat dilakukan setelah disetujui.",
        },
        { status: 400 }
      );
    }

    if (booking.approvalStatus === "REJECTED") {
      return NextResponse.json(
        {
          error:
            "Pesanan ini telah ditolak oleh admin dan tidak dapat dibayar.",
        },
        { status: 400 }
      );
    }

    // Determine charge amount: if deposit and paidAmount == 0, charge deposit. If deposit and deposit paid, charge settlement. If full, charge totalAmount.
    let chargeAmount = Number(booking.totalAmount);
    let purpose: "DOWN_PAYMENT" | "SETTLEMENT" | "FULL_PAYMENT" = "FULL_PAYMENT";

    if (booking.isDeposit) {
      if (Number(booking.paidAmount) === 0) {
        chargeAmount = Number(booking.depositAmount);
        purpose = "DOWN_PAYMENT";
      } else {
        chargeAmount = Number(booking.totalAmount) - Number(booking.paidAmount);
        purpose = "SETTLEMENT";
      }
    }

    // Generate unique payment order ID
    const payIndex = Date.now().toString().slice(-4);
    const midtransOrderId = `${booking.orderNumber}-PAY-${payIndex}`;

    // Create payment in DB
    const tripPayment = await prisma.tripPayment.create({
      data: {
        bookingId: booking.id,
        buyerId: user.id,
        purpose,
        midtransOrderId,
        amount: new Prisma.Decimal(chargeAmount),
        paymentMethod,
        status: "PENDING",
      },
    });

    const chargeRes = await createMidtransCharge({
      orderId: midtransOrderId,
      amount: chargeAmount,
      paymentMethod,
      customer: {
        first_name: booking.customerName,
        email: booking.customerEmail,
        phone: booking.customerPhone,
      },
      itemDetails: [
        {
          id: booking.tripId,
          name: `${booking.tripTitleSnapshot} (${
            purpose === "DOWN_PAYMENT"
              ? "Uang Muka / DP"
              : purpose === "SETTLEMENT"
              ? "Pelunasan Trip"
              : "Pembayaran Penuh"
          })`,
          price: Math.round(chargeAmount),
          quantity: 1,
        },
      ],
    });

    const normalized = parseChargeResponse(chargeRes, paymentMethod);

    await prisma.tripPayment.update({
      where: { id: tripPayment.id },
      data: {
        midtransTransactionId: normalized.transactionId || null,
        vaNumber: normalized.vaNumber || null,
        bank: normalized.bank || null,
        billerCode: normalized.billerCode || null,
        billKey: normalized.billKey || null,
        qrUrl: normalized.qrUrl || null,
        qrString: normalized.qrString || null,
        deepLinkUrl: normalized.deepLinkUrl || null,
        expiryTime: normalized.expiryTime ? new Date(normalized.expiryTime) : null,
        paymentInstructions: (normalized as unknown) as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({
      message: "Instruksi pembayaran berhasil dibuat",
      data: {
        paymentId: tripPayment.id,
        ...normalized,
      },
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[POST /api/trips/bookings/[orderNumber]/payment error]:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal membuat transaksi pembayaran",
      },
      { status: 400 }
    );
  }
}
