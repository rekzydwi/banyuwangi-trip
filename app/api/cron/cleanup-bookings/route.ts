import { NextRequest, NextResponse } from "next/server";
import { cleanupExpiredPendingReservations } from "@/lib/trip-service";

function verifyCronSecret(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return false;
  }

  // 1. Check Authorization header: Bearer <secret>
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    if (token === cronSecret) {
      return true;
    }
  }

  // 2. Check x-cron-secret header
  const headerSecret = request.headers.get("x-cron-secret")?.trim();
  if (headerSecret === cronSecret) {
    return true;
  }

  return false;
}

export async function GET(request: NextRequest) {
  return handleCleanup(request);
}

export async function POST(request: NextRequest) {
  return handleCleanup(request);
}

async function handleCleanup(request: NextRequest) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json(
      {
        error:
          "Unauthorized: CRON_SECRET tidak terkonfigurasi atau secret yang diberikan tidak valid",
      },
      { status: 401 }
    );
  }

  try {
    const result = await cleanupExpiredPendingReservations();
    return NextResponse.json({
      success: true,
      message: "Proses pembersihan reservasi kedaluwarsa berhasil dieksekusi",
      data: {
        ...result,
        executedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("[Cron cleanup-bookings error]:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menjalankan pembersihan reservasi kedaluwarsa",
      },
      { status: 500 }
    );
  }
}
