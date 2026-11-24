import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireBuyer, formatAuthError } from "@/lib/auth";
import { TripBookingCreateSchema } from "@/lib/trip-validators";
import { createTripBooking } from "@/lib/trip-service";
import { createMidtransCharge, parseChargeResponse } from "@/lib/midtrans";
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

    // 1. Create booking atomically
    const booking = await createTripBooking(
      user.id,
      parsed.data,
      { isDeposit }
    );

    // 2. If payment method provided and approval is not pending, generate payment immediately
    let paymentData = null;
    if (paymentMethod && booking.approvalStatus !== "PENDING") {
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

        const normalized = parseChargeResponse(chargeRes, paymentMethod);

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

export async function GET(request: NextRequest) {
  try {
    const user = await requireBuyer();
    const { searchParams } = new URL(request.url);

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = Math.min(50, Math.max(1, parseInt(searchParams.get("perPage") || "10", 10)));
    const status = searchParams.get("status");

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
        },
      }),
    ]);

    return NextResponse.json({
      data: bookings,
      pagination: {
        page,
        perPage,
        total,
        totalPages: Math.ceil(total / perPage),
      },
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}
