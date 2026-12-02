import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, extractAuthToken } from "@/lib/auth";
import { cuidSchema, TripRefundApproveSchema } from "@/lib/trip-validators";
import { approveTripRefund } from "@/lib/trip-service";
import { parseSafeJsonBody, handleRefundApiError } from "@/lib/refund-api-helpers";

/**
 * POST /api/admin/refunds/[id]/approve
 * Menyetujui pengajuan refund berstatus REQUESTED (nominal default requestedAmount atau parsial).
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

    const bodyResult = await parseSafeJsonBody(request, true);
    if (!bodyResult.ok) {
      return bodyResult.response;
    }

    const parsed = TripRefundApproveSchema.safeParse({
      ...bodyResult.data,
      refundId: idCheck.data,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi persetujuan refund gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await approveTripRefund(admin.id, {
      refundId: idCheck.data,
      approvedAmount: parsed.data.approvedAmount,
      adminNotes: parsed.data.adminNotes,
    });

    return NextResponse.json({
      message: result.message,
      data: result.refund,
    });
  } catch (error) {
    return handleRefundApiError(
      error,
      "POST /api/admin/refunds/[id]/approve",
      "Gagal menyetujui pengajuan refund"
    );
  }
}
