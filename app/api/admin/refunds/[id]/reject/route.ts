import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, extractAuthToken } from "@/lib/auth";
import { cuidSchema, TripRefundRejectSchema } from "@/lib/trip-validators";
import { rejectTripRefund } from "@/lib/trip-service";
import { parseSafeJsonBody, handleRefundApiError } from "@/lib/refund-api-helpers";

/**
 * POST /api/admin/refunds/[id]/reject
 * Menolak pengajuan refund berstatus REQUESTED dengan alasan wajib minimal 5 karakter.
 * Booking tetap CANCELLED dan tidak mengembalikan kuota.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(extractAuthToken(request));
    const { id } = await params;

    const idCheck = cuidSchema.safeParse(id?.trim());
    if (!idCheck.success) {
      return NextResponse.json(
        { error: "ID pengajuan refund tidak valid" },
        { status: 400 }
      );
    }

    const bodyResult = await parseSafeJsonBody(request, false);
    if (!bodyResult.ok) {
      return bodyResult.response;
    }

    const parsed = TripRefundRejectSchema.safeParse({
      ...bodyResult.data,
      refundId: idCheck.data,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi penolakan refund gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await rejectTripRefund(admin.id, {
      refundId: idCheck.data,
      rejectionReason: parsed.data.rejectionReason,
      adminNotes: parsed.data.adminNotes,
    });

    return NextResponse.json({
      message: result.message,
      data: result.refund,
    });
  } catch (error) {
    return handleRefundApiError(
      error,
      "POST /api/admin/refunds/[id]/reject",
      "Gagal menolak pengajuan refund"
    );
  }
}
