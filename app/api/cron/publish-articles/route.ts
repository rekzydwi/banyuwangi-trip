import { NextRequest, NextResponse } from "next/server";
import { syncScheduledArticles } from "@/lib/article-db";

function verifyCronSecret(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return false;
  }

  // 1. Cek Authorization header: Bearer <secret>
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    if (token === cronSecret) {
      return true;
    }
  }

  // 2. Cek x-cron-secret header
  const headerSecret = request.headers.get("x-cron-secret")?.trim();
  if (headerSecret === cronSecret) {
    return true;
  }

  return false;
}

export async function GET(request: NextRequest) {
  return handleSync(request);
}

export async function POST(request: NextRequest) {
  return handleSync(request);
}

async function handleSync(request: NextRequest) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json(
      {
        error: "Unauthorized: Kredensial CRON_SECRET tidak terkonfigurasi atau token secret yang diberikan tidak valid.",
      },
      { status: 401 }
    );
  }

  try {
    const result = await syncScheduledArticles();

    return NextResponse.json({
      success: true,
      message: "Proses publikasi otomatis artikel terjadwal selesai dieksekusi",
      data: {
        publishedCount: result.count,
        executedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("[Cron publish-articles error]:", error);
    return NextResponse.json(
      {
        error: "Terjadi kesalahan internal server saat menjalankan sinkronisasi artikel terjadwal",
      },
      { status: 500 }
    );
  }
}

