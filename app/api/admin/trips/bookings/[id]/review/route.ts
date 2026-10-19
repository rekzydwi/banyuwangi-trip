import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, formatAuthError } from "@/lib/auth";
import { TripBookingApprovalSchema } from "@/lib/trip-validators";
import { reviewLastMinuteBooking } from "@/lib/trip-service";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id: bookingId } = await params;

    const body = await request.json();
    const parsed = TripBookingApprovalSchema.safeParse({
      ...body,
      bookingId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi review persetujuan gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await reviewLastMinuteBooking(admin.id, parsed.data);

    return NextResponse.json({
      message: result.message,
      data: result.booking,
    });
  } catch (error) {
    const authErr = formatAuthError(error);
    if (authErr.status !== 500) {
      return NextResponse.json(
        { error: authErr.message },
        { status: authErr.status }
      );
    }

    console.error("[POST /api/admin/trips/bookings/[id]/review error]:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memproses persetujuan pesanan",
      },
      { status: 400 }
    );
  }
}
