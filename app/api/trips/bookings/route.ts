import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireBuyer, formatAuthError, extractAuthToken } from "@/lib/auth";
import { TripBookingCreateSchema } from "@/lib/trip-validators";
import { createTripBooking, recoverCheckoutPayment } from "@/lib/trip-service";
import { createMidtransCharge, parseChargeResponse } from "@/lib/midtrans";
import {
  BUYER_SAFE_REFUND_SELECT,
  sanitizeBuyerRefund,
} from "@/lib/refund-api-helpers";
import { Prisma } from "@prisma/client";

export async function POST(request: NextRequest) {
  try {
    const user = await requireBuyer();

    const rawBody = await request.json();
    const parsed = TripBookingCreateSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi data pemesanan gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const isDeposit = Boolean(rawBody.isDeposit);
    const paymentMethod = rawBody.paymentMethod as string | undefined;
    const idempotencyKey =
      request.headers.get("idempotency-key") ||
      request.headers.get("x-idempotency-key") ||
      parsed.data.idempotencyKey;

    // 1. Create booking atomically (with SEC-06 idempotency protection)
    const booking = await createTripBooking(
      user.id,
      parsed.data,
      { isDeposit, idempotencyKey: idempotencyKey || undefined }
    );

    // 2. If payment method provided and approval is not pending, handle payment
    let paymentData = null;
    const existingPayments = (booking as any).payments || [];
    const activePayment = existingPayments.find(
      (p: any) => p.status === "PENDING"
    );

    if (activePayment) {
      const recovery = await recoverCheckoutPayment({
        booking,
        activePayment,
        customer: {
          name: booking.customerName,
          email: booking.customerEmail,
          phone: booking.customerPhone,
        },
      });

      if (!recovery.success) {
        return NextResponse.json(
          {
            error: recovery.errorMessage || "Status pembayaran tidak dapat diverifikasi.",
            data: {
              booking,
              payment: null,
            },
          },
          { status: recovery.httpStatus || 400 }
        );
      }

      if (recovery.status === "RECOVERED_SUCCESS") {
        return NextResponse.json({
          message: "Pembayaran telah terkonfirmasi sukses di gateway.",
          data: {
            booking: recovery.bookingRecord || booking,
            payment: recovery.paymentRecord,
          },
        });
      }

      paymentData = recovery.paymentData;
    } else if (paymentMethod && booking.approvalStatus !== "PENDING") {
      const chargeAmount = isDeposit
        ? Number(booking.depositAmount)
        : Number(booking.totalAmount);

      const midtransOrderId = `${booking.orderNumber}-PAY1`;

      // Create Payment record in DB
      const tripPayment = await prisma.tripPayment.create({
        data: {
          bookingId: booking.id,
          buyerId: user.id,
          purpose: isDeposit ? "DOWN_PAYMENT" : "FULL_PAYMENT",
          midtransOrderId,
          amount: new Prisma.Decimal(chargeAmount),
          paymentMethod,
          status: "PENDING",
        },
      });

      try {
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
                isDeposit ? "Uang Muka / DP" : "Pembayaran Penuh"
              })`.slice(0, 50),
              price: Math.round(chargeAmount),
              quantity: 1,
            },
          ],
        });

        const normalized = await parseChargeResponse(chargeRes, paymentMethod);

        // Update payment with gateway details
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
            expiryTime: normalized.expiryTime
              ? new Date(normalized.expiryTime)
              : null,
            paymentInstructions: (normalized as unknown) as Prisma.InputJsonValue,
          },
        });

        paymentData = normalized;
      } catch (chargeErr) {
        console.error("[Midtrans charge initialization error]:", chargeErr);
      }
    }

    return NextResponse.json(
      {
        message:
          booking.approvalStatus === "PENDING"
            ? "Pemesanan berhasil dibuat dan sedang menunggu persetujuan admin untuk jadwal last-minute."
            : "Pemesanan berhasil dibuat. Silakan selesaikan pembayaran sebelum batas waktu reservasi.",
        data: {
          booking,
          payment: paymentData,
        },
      },
      { status: 201 }
    );
  } catch (error) {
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

    console.error("[POST /api/trips/bookings error]:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memproses pemesanan",
      },
      { status: 400 }
    );
  }
}

const ALLOWED_BOOKING_STATUSES = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
] as const;

export async function GET(request: NextRequest) {
  try {
    const user = await requireBuyer(extractAuthToken(request));
    const { searchParams } = new URL(request.url);

    const pageParam = searchParams.get("page");
    const perPageParam = searchParams.get("perPage");
    const page = Math.max(1, parseInt(pageParam || "1", 10) || 1);
    const perPage = Math.min(50, Math.max(1, parseInt(perPageParam || "10", 10) || 10));
    const status = searchParams.get("status")?.trim();

    if (
      status &&
      !(ALLOWED_BOOKING_STATUSES as readonly string[]).includes(status)
    ) {
      return NextResponse.json(
        { error: "Filter status pemesanan tidak valid." },
        { status: 400 }
      );
    }

    const where: Prisma.TripBookingWhereInput = {
      buyerId: user.id,
    };

    if (status) {
      where.status = status as Prisma.EnumTripBookingStatusFilter["equals"];
    }

    const [total, bookings] = await Promise.all([
      prisma.tripBooking.count({ where }),
      prisma.tripBooking.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          trip: {
            select: {
              id: true,
              title: true,
              slug: true,
              coverImage: true,
              durationLabel: true,
            },
          },
          items: true,
          payments: {
            orderBy: { createdAt: "desc" },
            take: 5,
            select: {
              id: true,
              purpose: true,
              amount: true,
              status: true,
              paymentMethod: true,
              vaNumber: true,
              bank: true,
              billerCode: true,
              billKey: true,
              qrUrl: true,
              qrString: true,
              expiryTime: true,
              paidAt: true,
              createdAt: true,
            },
          },
          refunds: {
            orderBy: { createdAt: "desc" },
            select: BUYER_SAFE_REFUND_SELECT,
          },
        },
      }),
    ]);

    const safeBookings = bookings.map((booking) => ({
      ...booking,
      refunds: booking.refunds.map(sanitizeBuyerRefund),
    }));

    return NextResponse.json({
      data: safeBookings,
      pagination: {
        page,
        perPage,
        total,
        totalPages: Math.ceil(total / perPage),
      },
    });
  } catch (error) {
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
    console.error("[GET /api/trips/bookings error]:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar pemesanan" },
      { status: 500 }
    );
  }
}
