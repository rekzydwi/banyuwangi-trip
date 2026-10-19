import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, formatAuthError } from "@/lib/auth";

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
      include: {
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
          orderBy: { createdAt: "desc" },
        },
        refunds: {
          orderBy: { createdAt: "desc" },
        },
      },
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

    return NextResponse.json({ data: booking });
  } catch (error) {
    const authErr = formatAuthError(error);
    return NextResponse.json(
      { error: authErr.message },
      { status: authErr.status }
    );
  }
}
