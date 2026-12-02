import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, extractAuthToken } from "@/lib/auth";
import { cuidSchema, TripRefundProcessSchema } from "@/lib/trip-validators";
import { processTripRefund } from "@/lib/trip-service";
import { parseSafeJsonBody, handleRefundApiError } from "@/lib/refund-api-helpers";

/**
 * POST /api/admin/refunds/[id]/process
 * Menyelesaikan disbursement refund berstatus APPROVED setelah transfer manual dilakukan
 * dan bukti transfer Cloudinary (HTTPS folder trip-banyuwangi/refund-proofs) dilampirkan.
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

    const parsed = TripRefundProcessSchema.safeParse({
      ...bodyResult.data,
      refundId: idCheck.data,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi pemrosesan refund gagal",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await processTripRefund(admin.id, {
      refundId: idCheck.data,
      processedAmount: parsed.data.processedAmount,
      transferProofUrl: parsed.data.transferProofUrl,
      adminNotes: parsed.data.adminNotes,
    });

    return NextResponse.json({
      message: result.message,
      data: result.refund,
    });
  } catch (error) {
    return handleRefundApiError(
      error,
      "POST /api/admin/refunds/[id]/process",
      "Gagal memproses pencairan refund"
    );
  }
}
