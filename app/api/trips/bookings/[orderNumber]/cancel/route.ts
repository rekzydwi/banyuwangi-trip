import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireBuyer, formatAuthError } from "@/lib/auth";
import { cancelTripBooking } from "@/lib/trip-service";
import { z } from "zod";

const CancelRequestSchema = z.object({
  reason: z
    .string()
    .min(5, "Alasan pembatalan minimal 5 karakter")
    .max(1000, "Alasan pembatalan maksimal 1000 karakter"),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderNumber: string }> }
) {
  try {
    const user = await requireBuyer();
    const { orderNumber } = await params;

    const body = await request.json();
    const parsed = CancelRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Alasan pembatalan tidak valid",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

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
        { error: "Anda tidak berhak membatalkan pesanan ini" },
        { status: 403 }
      );
    }

    const result = await cancelTripBooking({
      bookingId: booking.id,
      cancelledById: user.id,
      reason: parsed.data.reason,
      isAdmin: user.role === "ADMIN",
    });

    return NextResponse.json({
      message: result.message,
      data: {
        booking: result.booking,
        refund: result.refund,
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

    console.error("[POST /api/trips/bookings/[orderNumber]/cancel error]:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal membatalkan pemesanan trip",
      },
      { status: 400 }
    );
  }
}
