import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, extractAuthToken } from "@/lib/auth";
import { AdminRefundsQuerySchema } from "@/lib/trip-validators";
import { getAdminTripRefunds } from "@/lib/trip-service";
import { handleRefundApiError } from "@/lib/refund-api-helpers";

/**
 * GET /api/admin/refunds
 * Mengambil daftar pengajuan refund untuk dashboard admin dengan filter status,
 * pencarian orderNumber / informasi buyer / rekening, dan pagination.
 */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin(extractAuthToken(request));

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const searchParam = searchParams.get("search");
    const pageParam = searchParams.get("page");
    const perPageParam = searchParams.get("perPage");

    const parsed = AdminRefundsQuerySchema.safeParse({
      status: statusParam === null || statusParam === "" ? undefined : statusParam,
      search: searchParam === null || searchParam === "" ? undefined : searchParam,
      page: pageParam === null || pageParam === "" ? undefined : pageParam,
      perPage: perPageParam === null || perPageParam === "" ? undefined : perPageParam,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Parameter query daftar refund tidak valid",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await getAdminTripRefunds({
      status: parsed.data.status,
      search: parsed.data.search,
      page: parsed.data.page,
      perPage: parsed.data.perPage,
    });

    return NextResponse.json({
      data: result.refunds,
      pagination: result.pagination,
      counts: result.counts,
    });
  } catch (error) {
    return handleRefundApiError(
      error,
      "GET /api/admin/refunds",
      "Gagal memuat daftar pengajuan refund"
    );
  }
}
